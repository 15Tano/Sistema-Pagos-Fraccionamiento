<?php

namespace App\Http\Controllers;

use App\Models\CorteAnual;
use App\Models\Vecino;
use App\Services\IngresosCorteAnual;
use App\Services\VigenciasPorPago;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CorteAnualController extends Controller
{
    public function __construct(private IngresosCorteAnual $ingresos) {}

    public function show(Request $request, int $anio)
    {
        $this->autorizar($request, $anio);

        return DB::transaction(function () use ($anio) {
            $corte = CorteAnual::find($anio);
            $hasta = $corte?->hasta ?? $this->ultimaFecha($anio);
            $eventos = $corte?->eventos()->select('id', 'tipo', 'usuario', 'datos', 'created_at')
                ->orderBy('id')->get() ?? collect();
            $ajustes = $this->ajustes($eventos);
            $movimientos = $this->ingresos->movimientos($anio, $hasta);
            $huella = $this->ingresos->huella($movimientos);
            $cierre = $eventos->firstWhere('id', $corte?->cierre_id);

            return [
                'anio' => $anio,
                'hasta' => $hasta,
                'fecha_maxima' => $this->ultimaFecha($anio),
                'revision' => $corte?->revision ?? 0,
                'huella' => $huella,
                'resumen' => $cierre?->datos['resumen']
                    ?? $this->ingresos->resumen($hasta, $movimientos, $ajustes, $corte?->comprobado_centavos),
                'ajustes' => $ajustes,
                'cierre' => $cierre,
                'cambios_posteriores' => $cierre !== null && $cierre->datos['huella'] !== $huella,
                'eventos' => $eventos->reverse()->values(),
            ];
        });
    }

    public function movimientos(Request $request, int $anio)
    {
        $this->autorizar($request, $anio);
        $filtros = $request->validate([
            'mes' => 'required|integer|between:1,12',
            'buscar' => 'nullable|string|max:100',
            'concepto' => ['nullable', Rule::in(IngresosCorteAnual::CONCEPTOS)],
            'pagina' => 'nullable|integer|min:1|max:100000',
        ]);

        return DB::transaction(function () use ($anio, $filtros) {
            $corte = CorteAnual::find($anio);
            $hasta = $corte?->hasta ?? $this->ultimaFecha($anio);
            $movimientos = $corte?->cierre_id
                ? collect($corte->eventos()->findOrFail($corte->cierre_id)->movimientos)
                : $this->ingresos->movimientos($anio, $hasta);
            $buscar = Str::lower(Str::ascii($filtros['buscar'] ?? ''));
            $concepto = $filtros['concepto'] ?? null;
            $pagina = (int) ($filtros['pagina'] ?? 1);
            $filtrados = $movimientos->filter(function (array $fila) use ($filtros, $concepto, $buscar) {
                $texto = implode(' ', [$fila['referencia'], $fila['folio'], $fila['domicilio'] ?? '']);

                return (int) substr($fila['fecha'], 5, 2) === (int) $filtros['mes']
                    && ($concepto === null || $fila['concepto'] === $concepto)
                    && str_contains(Str::lower(Str::ascii($texto)), $buscar);
            });

            return [
                'total' => $filtrados->count(),
                'paginas' => max(1, (int) ceil($filtrados->count() / 20)),
                'filas' => $filtrados->forPage($pagina, 20)->values()->map(fn (array $fila) => [
                    ...$fila,
                    'huella' => $this->ingresos->huella($fila),
                ]),
            ];
        });
    }

    public function guardar(Request $request, int $anio)
    {
        $this->autorizar($request, $anio);
        $datos = $request->validate([
            'hasta' => "required|date_format:Y-m-d|after_or_equal:$anio-01-01|before_or_equal:".$this->ultimaFecha($anio),
            'comprobado_centavos' => 'present|nullable|integer|between:0,99999999999',
        ]);

        return $this->modificar($request, $anio, function (CorteAnual $corte) use ($datos) {
            $ajustes = $this->ajustes($this->eventosAjuste($corte));
            if ($ajustes->contains(fn ($ajuste) => $ajuste['fecha'] > $datos['hasta'])) {
                throw ValidationException::withMessages(['hasta' => 'Hay ajustes activos después de esa fecha. Reviértelos antes de acortar el periodo.']);
            }

            $anterior = $corte->only(['hasta', 'comprobado_centavos']);
            $corte->fill($datos);

            return ['conciliacion', ['anterior' => $anterior, ...$datos]];
        }, crear: true);
    }

    public function ajustar(Request $request, int $anio)
    {
        return $this->modificar($request, $anio, function (CorteAnual $corte) use ($request, $anio) {
            $datos = $request->validate([
                'fecha' => "required|date_format:Y-m-d|after_or_equal:$anio-01-01|before_or_equal:".$corte->hasta,
                'centavos' => 'required|integer|between:-999999999,999999999|not_in:0',
                'motivo' => 'required|string|max:500',
                'referencia' => 'required|string|max:120',
            ]);

            return ['ajuste', $datos];
        });
    }

    public function revertir(Request $request, int $anio, int $evento)
    {
        return $this->modificar($request, $anio, function (CorteAnual $corte) use ($request, $evento) {
            $datos = $request->validate(['motivo' => 'required|string|max:500']);
            $ajuste = $this->ajustes($this->eventosAjuste($corte))->firstWhere('id', $evento);
            abort_unless($ajuste, 409, 'Ese ajuste ya no está activo en el corte.');

            return ['reversion', ['ajuste_id' => $evento, ...$datos]];
        });
    }

    public function corregirPago(Request $request, int $anio, int $pago)
    {
        return $this->modificar($request, $anio, function (CorteAnual $corte) use ($request, $pago, $anio) {
            $datos = $request->validate([
                'fecha' => 'required|date_format:Y-m-d|before_or_equal:'.$this->hoy(),
                'mes' => 'required|date_format:Y-m',
                'tipo' => 'required|in:ordinario,extraordinario',
                'cuota_base' => 'nullable|in:280,300,500',
                'motivo' => 'required|string|max:500',
                'huella' => 'required|string|size:64',
            ]);
            $pago = $this->ingresos->pagosDelPeriodo($anio, $corte->hasta)
                ->with('vecino:id,nombre,calle,numero_casa')
                ->lockForUpdate()->findOrFail($pago);
            $antes = $this->ingresos->pago($pago);
            abort_if($datos['huella'] !== $this->ingresos->huella($antes), 409, 'El pago cambió. Actualiza los movimientos y vuelve a revisarlo.');

            $cuota = $datos['cuota_base'] ?? null;
            if ($pago->tipo !== $datos['tipo'] && $cuota === null) {
                throw ValidationException::withMessages(['cuota_base' => 'Selecciona la cuota base al cambiar el tipo de pago.']);
            }
            $cambiaMes = $pago->mes !== $datos['mes'];
            if ($cambiaMes) {
                Vecino::whereKey($pago->vecino_id)->lockForUpdate()->first();
                if ($pago->newQuery()->where('vecino_id', $pago->vecino_id)->where('mes', $datos['mes'])->exists()) {
                    throw ValidationException::withMessages(['mes' => 'Este vecino ya tiene un pago para ese mes.']);
                }
            }

            $pago->fill(['fecha_de_cobro' => $datos['fecha'], 'mes' => $datos['mes'], 'tipo' => $datos['tipo']]);
            if ($cuota !== null) {
                $pago->cantidad = (int) $cuota + ($datos['tipo'] === 'extraordinario' ? PagoController::RECARGO_EXTRA : 0);
            }
            if (!$pago->isDirty()) {
                throw ValidationException::withMessages(['pago' => 'Cambia al menos un dato del pago.']);
            }
            $pago->save();
            if ($cambiaMes) {
                DB::afterCommit(fn () => app(VigenciasPorPago::class)->sincronizar($pago->vecino_id));
            }

            return ['pago_corregido', [
                'motivo' => $datos['motivo'],
                'anterior' => $antes,
                'nuevo' => $this->ingresos->pago($pago),
            ]];
        });
    }

    public function cerrar(Request $request, int $anio)
    {
        return $this->modificar($request, $anio, function (CorteAnual $corte) use ($request, $anio) {
            $datos = $request->validate([
                'huella' => 'required|string|size:64',
                'firma' => 'required|string|max:120',
                'motivo' => 'nullable|string|max:500',
            ]);

            abort_if($corte->comprobado_centavos === null, 422, 'Guarda el monto comprobado antes de cerrar.');
            $movimientos = $this->ingresos->movimientos($anio, $corte->hasta);
            $huella = $this->ingresos->huella($movimientos);
            abort_if($datos['huella'] !== $huella, 409, 'Los movimientos cambiaron. Actualiza el corte y revisa las cifras antes de cerrar.');
            $resumen = $this->ingresos->resumen(
                $corte->hasta, $movimientos, $this->ajustes($this->eventosAjuste($corte)), $corte->comprobado_centavos,
            );

            if ($resumen['total']['diferencia'] !== 0 && empty($datos['motivo'])) {
                throw ValidationException::withMessages(['motivo' => 'Explica la diferencia pendiente antes de cerrar.']);
            }

            return ['cierre', [
                'hasta' => $corte->hasta,
                'firma' => $datos['firma'],
                'motivo' => $datos['motivo'] ?? null,
                'resumen' => $resumen,
                'huella' => $huella,
            ], $movimientos->all()];
        });
    }

    public function reabrir(Request $request, int $anio)
    {
        return $this->modificar($request, $anio, function (CorteAnual $corte) use ($request) {
            $datos = $request->validate(['motivo' => 'required|string|max:500']);
            $cierreId = $corte->cierre_id;
            $corte->cierre_id = null;

            return ['reapertura', ['cierre_id' => $cierreId, ...$datos]];
        }, cerrado: true);
    }

    private function modificar(Request $request, int $anio, Closure $operacion, bool $crear = false, bool $cerrado = false)
    {
        $this->autorizar($request, $anio);
        $datos = $request->validate(['revision' => 'required|integer|min:0']);

        return DB::transaction(function () use ($request, $anio, $operacion, $crear, $cerrado, $datos) {
            if ($crear) {
                DB::table('cortes_anuales')->insertOrIgnore([
                    'anio' => $anio, 'hasta' => $this->ultimaFecha($anio), 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
            $corte = CorteAnual::lockForUpdate()->find($anio);
            abort_if(!$corte || $corte->revision !== (int) $datos['revision'], 409, 'El corte cambió. Actualiza la pestaña antes de continuar.');
            abort_if(($corte->cierre_id !== null) !== $cerrado, 409, $cerrado ? 'El corte ya está abierto.' : 'Reabre el corte para hacer cambios.');

            $resultado = $operacion($corte);
            [$tipo, $detalle] = $resultado;
            $evento = $corte->eventos()->create([
                'tipo' => $tipo, 'datos' => $detalle, 'movimientos' => $resultado[2] ?? null,
                'usuario_id' => $request->user()->id, 'usuario' => $request->user()->name,
            ]);
            if ($tipo === 'cierre') {
                $corte->cierre_id = $evento->id;
            }
            $corte->revision++;
            $corte->save();

            return ['revision' => $corte->revision];
        }, 3);
    }

    private function eventosAjuste(CorteAnual $corte): Collection
    {
        return $corte->eventos()->whereIn('tipo', ['ajuste', 'reversion'])
            ->select('id', 'tipo', 'usuario', 'datos', 'created_at')->orderBy('id')->get();
    }

    private function ajustes(Collection $eventos): Collection
    {
        $revertidos = $eventos->where('tipo', 'reversion')->pluck('datos.ajuste_id');

        return $eventos->where('tipo', 'ajuste')->whereNotIn('id', $revertidos)
            ->map(fn ($evento) => ['id' => $evento->id, ...$evento->datos, 'usuario' => $evento->usuario])->values();
    }

    private function autorizar(Request $request, int $anio): void
    {
        abort_unless($request->user()->role === 'admin', 403, 'Solo el administrador puede gestionar el corte anual.');
        abort_if($anio < 2000 || $anio > (int) substr($this->hoy(), 0, 4), 404);
    }

    private function ultimaFecha(int $anio): string
    {
        return min($this->hoy(), "$anio-12-31");
    }

    private function hoy(): string
    {
        return CarbonImmutable::now(IngresosCorteAnual::ZONA)->toDateString();
    }
}
