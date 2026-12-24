<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Vecino;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class VisitaController extends Controller
{
    private const PUERTAS = ['entrada' => 1, 'salida' => 2];

    public function misPases(Request $request): JsonResponse
    {
        abort_unless($request->user()->role === 'residente', 403);
        $vecino = $this->vecinoHabilitado($request);
        if (!$vecino) {
            return $this->json(['habilitado' => false, 'pases' => []]);
        }

        $ahora = CarbonImmutable::now('UTC');
        $pases = DB::table('visita_pases')->where('emitido_por', $request->user()->id)
            ->where('vecino_uuid', $vecino->uuid)->where('vence_at', '>', $ahora->toDateTimeString())
            ->whereNull('cancelado_at')->latest()->get();

        return $this->json(['habilitado' => true, 'pases' => $pases->map(fn ($pase) => $this->detalle($pase, $ahora, true))]);
    }

    public function crear(Request $request): JsonResponse
    {
        $vecino = $this->vecinoHabilitado($request);
        abort_unless($vecino, 403, 'Esta cuenta no está habilitada para el piloto.');
        $ahora = CarbonImmutable::now('UTC');
        $vence = $ahora->setTimezone('America/Mexico_City')->addDay()->startOfDay()->utc();
        $codigo = 'VISITA1-'.bin2hex(random_bytes(24));
        $pase = [
            'id' => (string) Str::uuid(),
            'vecino_uuid' => $vecino->uuid,
            'simulado' => !config('visitas.actuacion_habilitada'),
            'emitido_por' => $request->user()->id,
            'nombre_emisor' => $vecino->nombre,
            'domicilio' => trim($vecino->calle.' '.$vecino->numero_casa),
            'codigo_hash' => hash('sha256', $codigo),
            'codigo_cifrado' => Crypt::encryptString($codigo),
            'vence_at' => $vence->toDateTimeString(),
            'cancelado_at' => null,
            'created_at' => $ahora->toDateTimeString(),
        ];
        DB::table('visita_pases')->insert($pase);

        return $this->json($this->detalle((object) $pase, $ahora, true), 201);
    }

    public function cancelar(Request $request, string $id): JsonResponse
    {
        $vecino = $this->vecinoHabilitado($request);
        abort_unless($vecino, 403);
        DB::transaction(function () use ($request, $vecino, $id) {
            $pase = DB::table('visita_pases')->where('id', $id)->where('vecino_uuid', $vecino->uuid)
                ->where('emitido_por', $request->user()->id)->lockForUpdate()->first();
            abort_unless($pase, 404);
            $ahora = CarbonImmutable::now('UTC')->toDateTimeString();
            DB::table('visita_pases')->where('id', $id)->whereNull('cancelado_at')->update(['cancelado_at' => $ahora]);
            DB::table('visita_ordenes')->where('pase_id', $id)->where('estado', 'pendiente')->update(['estado' => 'cancelada']);
        }, 3);

        return $this->json(['cancelado' => true]);
    }

    public function consultar(Request $request): JsonResponse
    {
        $this->vigilancia($request);
        $hash = $this->hashCodigo($request);
        $pase = DB::table('visita_pases')->where('codigo_hash', $hash)->first();
        abort_unless($pase && in_array($pase->vecino_uuid, config('visitas.vecino_uuids'), true), 404, 'QR no reconocido.');

        return $this->json($this->detalle($pase, CarbonImmutable::now('UTC')));
    }

    public function autorizar(Request $request): JsonResponse
    {
        $this->vigilancia($request);
        $hash = $this->hashCodigo($request);
        $sentido = $request->validate(['sentido' => ['required', Rule::in(array_keys(self::PUERTAS))]])['sentido'];
        return DB::transaction(function () use ($request, $hash, $sentido) {
            $pase = DB::table('visita_pases')->where('codigo_hash', $hash)->lockForUpdate()->first();
            abort_unless($pase && in_array($pase->vecino_uuid, config('visitas.vecino_uuids'), true), 404, 'QR no reconocido.');
            $ahora = CarbonImmutable::now('UTC');
            $vencePase = CarbonImmutable::parse($pase->vence_at, 'UTC');
            abort_if($pase->cancelado_at !== null || $vencePase <= $ahora, 410, 'Este pase ya no está vigente.');
            // El candado del pase y la restricción única hacen que un sentido solo produzca una orden.
            abort_if(DB::table('visita_ordenes')->where('pase_id', $pase->id)->where('sentido', $sentido)->exists(),
                409, 'Ya hay una autorización para este sentido. Consulta su estado.');
            $simulado = (bool) $pase->simulado;
            $agente = null;
            if (!$simulado) {
                abort_unless(config('visitas.actuacion_habilitada'), 503, 'La apertura física está deshabilitada. Genera un pase de prueba.');
                $agente = config('visitas.agent_id');
                abort_unless($agente && DB::table('control_acceso_agentes')->where('id', $agente)->whereNull('revoked_at')->exists(),
                    503, 'La caseta aún no está habilitada para recibir órdenes.');
            }
            $orden = [
                'id' => (string) Str::uuid(), 'pase_id' => $pase->id, 'autorizado_por' => $request->user()->id,
                'agente_id' => $agente, 'sentido' => $sentido, 'estado' => $simulado ? 'simulada' : 'pendiente',
                'vence_at' => $ahora->addSeconds(25)->min($vencePase)->toDateTimeString(),
                'created_at' => $ahora->toDateTimeString(),
                'resultado_at' => $simulado ? $ahora->toDateTimeString() : null,
            ];
            DB::table('visita_ordenes')->insert($orden);

            return $this->json($this->detalle($pase, $ahora), $simulado ? 200 : 202);
        }, 3);
    }

    public function recoger(Request $request): JsonResponse
    {
        $agente = $this->agente($request);

        return DB::transaction(function () use ($agente) {
            $ahora = CarbonImmutable::now('UTC')->toDateTimeString();
            $orden = DB::table('visita_ordenes')->where('agente_id', $agente)->where('estado', 'pendiente')
                ->where('vence_at', '>', $ahora)->whereExists(function ($query) {
                    $query->selectRaw('1')->from('visita_pases')->whereColumn('visita_pases.id', 'visita_ordenes.pase_id')
                        ->where('simulado', false)->whereNull('cancelado_at')->whereIn('vecino_uuid', config('visitas.vecino_uuids'));
                })->oldest()->orderBy('id')->lockForUpdate()->first();

            if (!$orden) {
                return $this->json(['orden' => null]);
            }
            // Una orden reclamada jamás se vuelve a entregar, aunque se pierda la respuesta HTTP.
            $updated = DB::table('visita_ordenes')->where('id', $orden->id)->where('estado', 'pendiente')
                ->where('vence_at', '>', CarbonImmutable::now('UTC')->toDateTimeString())->update(['estado' => 'reclamada']);

            return $this->json(['orden' => $updated ? [
                'id' => $orden->id, 'puerta' => self::PUERTAS[$orden->sentido],
                'vence_at' => CarbonImmutable::parse($orden->vence_at, 'UTC')->toIso8601String(),
            ] : null]);
        }, 3);
    }

    public function resultado(Request $request, string $id): JsonResponse
    {
        $agente = $this->agente($request);
        $estado = $request->validate(['estado' => ['required', Rule::in(['aceptada', 'fallida', 'incierta'])]])['estado'];

        return DB::transaction(function () use ($id, $agente, $estado) {
            $query = DB::table('visita_ordenes')->where('agente_id', $agente)->where('id', $id);
            $orden = (clone $query)->lockForUpdate()->first();
            abort_unless($orden, 404);
            abort_unless(in_array($orden->estado, ['reclamada', $estado], true), 409);
            if ($orden->estado === 'reclamada') {
                $query->update(['estado' => $estado, 'resultado_at' => CarbonImmutable::now('UTC')->toDateTimeString()]);
            }

            return $this->json(['estado' => $estado]);
        }, 3);
    }

    private function detalle(object $pase, CarbonImmutable $ahora, bool $incluirCodigo = false): array
    {
        $vigente = $pase->cancelado_at === null && CarbonImmutable::parse($pase->vence_at, 'UTC') > $ahora;
        $ordenes = DB::table('visita_ordenes')->where('pase_id', $pase->id)->get()->keyBy('sentido');
        $sentidos = [];
        foreach (self::PUERTAS as $sentido => $puerta) {
            $orden = $ordenes->get($sentido);
            $estado = $orden->estado ?? ($vigente ? 'disponible' : 'indisponible');
            if ($orden && CarbonImmutable::parse($orden->vence_at, 'UTC') <= $ahora) {
                $estado = match ($estado) {
                    'pendiente' => 'vencida', 'reclamada' => 'incierta', default => $estado,
                };
            }
            $sentidos[$sentido] = $estado;
        }

        return [
            'id' => $pase->id, 'generado_por' => $pase->nombre_emisor, 'domicilio' => $pase->domicilio,
            'simulado' => (bool) $pase->simulado,
            'vence_at' => CarbonImmutable::parse($pase->vence_at, 'UTC')->toIso8601String(),
            'estado' => $pase->cancelado_at !== null ? 'cancelado' : ($vigente ? 'vigente' : 'vencido'),
            'sentidos' => $sentidos,
            ...($incluirCodigo ? ['codigo' => Crypt::decryptString($pase->codigo_cifrado)] : []),
        ];
    }

    private function vecinoHabilitado(Request $request): ?Vecino
    {
        return config('visitas.enabled') && $request->user()->role === 'residente'
            ? Vecino::where('user_id', $request->user()->id)->whereIn('uuid', config('visitas.vecino_uuids'))->first()
            : null;
    }

    private function vigilancia(Request $request): void
    {
        abort_unless(config('visitas.enabled'), 404);
        abort_unless($request->user()->role === 'vigilancia', 403);
    }

    private function agente(Request $request): string
    {
        abort_unless(config('visitas.enabled') && config('visitas.actuacion_habilitada'), 404);
        $id = $request->attributes->get('control_access_agent_id');
        abort_unless($id && $id === config('visitas.agent_id'), 403);

        return $id;
    }

    private function hashCodigo(Request $request): string
    {
        $codigo = $request->validate(['codigo' => ['required', 'string', 'regex:/\AVISITA1-[a-f0-9]{48}\z/']])['codigo'];

        return hash('sha256', $codigo);
    }

    private function json(array $data, int $status = 200): JsonResponse
    {
        return response()->json($data, $status)->header('Cache-Control', 'private, no-store');
    }
}
