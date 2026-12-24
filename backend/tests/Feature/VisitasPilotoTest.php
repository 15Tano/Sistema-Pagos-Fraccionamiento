<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class VisitasPilotoTest extends TestCase
{
    private const AGENTE = '54d110e4-313a-45e3-bcc6-7761f3df8721';
    private User $residente;
    private User $segundaResidente;
    private User $vigilante;
    private string $llave;

    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:',
            'app.key' => 'base64:'.base64_encode(random_bytes(32)), 'cache.default' => 'array']);
        DB::purge('sqlite');
        Schema::create('users', function ($table) {
            $table->id();
            $table->string('name');
            $table->string('role');
        });
        Schema::create('vecinos', function ($table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('user_id')->constrained();
            $table->string('nombre');
            $table->string('calle');
            $table->string('numero_casa');
        });
        (require database_path('migrations/2026_10_23_210000_create_control_acceso_ingestion_tables.php'))->up();
        (require database_path('migrations/2026_12_23_230000_create_visitas_piloto.php'))->up();

        $this->residente = $this->cuenta('residente', 'Alex Prado');
        $this->segundaResidente = $this->cuenta('residente', 'Luz Robles');
        $this->vigilante = $this->cuenta('vigilancia', 'Vigilante de ensayo');
        $uuids = [];
        foreach ([$this->residente, $this->segundaResidente] as $user) {
            $uuid = (string) Str::uuid();
            DB::table('vecinos')->insert(['uuid' => $uuid, 'user_id' => $user->id, 'nombre' => $user->name,
                'calle' => 'Calle de ensayo', 'numero_casa' => '1']);
            $uuids[] = $uuid;
        }
        config(['visitas.enabled' => true, 'visitas.vecino_uuids' => $uuids, 'visitas.agent_id' => self::AGENTE,
            'visitas.actuacion_habilitada' => true]);
        $this->travelTo(CarbonImmutable::parse('2026-12-23 15:00:00', 'America/Mexico_City'));
        $this->llave = 'sica_'.str_repeat('d', 64);
        DB::table('control_acceso_agentes')->insert(['id' => self::AGENTE, 'nombre' => 'Ensayo',
            'device_serial' => 'SIMULADO', 'token_hash' => hash('sha256', $this->llave),
            'created_at' => now(), 'updated_at' => now()]);
    }

    private function cuenta(string $role, string $name): User
    {
        $id = DB::table('users')->insertGetId(compact('role', 'name'));

        return User::findOrFail($id);
    }

    private function pase(): array
    {
        Sanctum::actingAs($this->residente);

        return $this->postJson('/api/visitas/pases')->assertCreated()->json();
    }

    public function test_pase_de_prueba_jamas_entrega_una_orden_a_la_dell(): void
    {
        config(['visitas.actuacion_habilitada' => false, 'visitas.agent_id' => null]);
        $pase = $this->pase();
        $this->assertTrue($pase['simulado']);
        Sanctum::actingAs($this->vigilante);
        $entrada = ['codigo' => $pase['codigo'], 'sentido' => 'entrada'];
        $this->postJson('/api/visitas/autorizar', $entrada)->assertOk()
            ->assertJsonPath('simulado', true)->assertJsonPath('sentidos.entrada', 'simulada')
            ->assertJsonPath('sentidos.salida', 'disponible');
        $this->postJson('/api/visitas/autorizar', $entrada)->assertConflict();
        $this->withToken($this->llave)->postJson('/api/control-acceso/agente/visitas/recoger')->assertNotFound();
        config(['visitas.actuacion_habilitada' => true, 'visitas.agent_id' => self::AGENTE]);
        $this->postJson('/api/visitas/autorizar', ['codigo' => $pase['codigo'], 'sentido' => 'salida'])
            ->assertOk()->assertJsonPath('sentidos.salida', 'simulada');
        $this->assertDatabaseMissing('visita_ordenes', ['pase_id' => $pase['id'], 'agente_id' => self::AGENTE]);
        $this->postJson('/api/control-acceso/agente/visitas/recoger')->assertOk()->assertJsonPath('orden', null);
    }

    public function test_pase_fisico_se_bloquea_mientras_esta_deshabilitada_la_apertura(): void
    {
        $pase = $this->pase();
        $this->assertFalse($pase['simulado']);
        config(['visitas.actuacion_habilitada' => false]);
        Sanctum::actingAs($this->vigilante);
        $this->postJson('/api/visitas/autorizar', ['codigo' => $pase['codigo'], 'sentido' => 'entrada'])->assertServiceUnavailable();
        $this->assertDatabaseMissing('visita_ordenes', ['pase_id' => $pase['id']]);
    }

    public function test_solo_vecinos_incluidos_emiten_y_vigilancia_ve_al_emisor(): void
    {
        $pase = $this->pase();
        $this->assertSame('2026-12-24T06:00:00+00:00', $pase['vence_at']);
        $this->assertDatabaseMissing('visita_pases', ['codigo_cifrado' => $pase['codigo']]);
        Sanctum::actingAs($this->segundaResidente);
        $this->postJson('/api/visitas/pases')->assertCreated()->assertJsonPath('generado_por', 'Luz Robles');
        $this->getJson('/api/visitas/mis-pases')->assertOk()->assertJsonCount(1, 'pases');
        $this->deleteJson('/api/visitas/pases/'.$pase['id'])->assertNotFound();
        $tercero = $this->cuenta('residente', 'Alex Prado');
        DB::table('vecinos')->insert(['uuid' => (string) Str::uuid(), 'user_id' => $tercero->id,
            'nombre' => 'Alex Prado', 'calle' => 'Ensayo', 'numero_casa' => '8']);
        Sanctum::actingAs($tercero);
        $this->getJson('/api/visitas/mis-pases')->assertOk()->assertJsonPath('habilitado', false);
        $this->postJson('/api/visitas/pases')->assertForbidden();
        $this->postJson('/api/visitas/consultar', ['codigo' => $pase['codigo']])->assertForbidden();
        Sanctum::actingAs($this->vigilante);
        $this->postJson('/api/visitas/consultar', ['codigo' => $pase['codigo']])->assertOk()
            ->assertJsonPath('generado_por', 'Alex Prado')->assertJsonMissingPath('codigo');
        $this->postJson('/api/visitas/pases')->assertForbidden();
    }

    public function test_un_uso_por_sentido_y_entrega_no_repetible_a_la_caseta(): void
    {
        $pase = $this->pase();
        Sanctum::actingAs($this->vigilante);
        foreach (['entrada', 'salida'] as $sentido) {
            $data = ['codigo' => $pase['codigo'], 'sentido' => $sentido];
            $this->postJson('/api/visitas/autorizar', $data)->assertAccepted()->assertJsonPath('sentidos.'.$sentido, 'pendiente');
            $this->postJson('/api/visitas/autorizar', $data)->assertConflict();
            $this->travel(1)->seconds();
        }
        $this->withToken($this->llave);
        foreach ([1, 2] as $puerta) {
            $orden = $this->postJson('/api/control-acceso/agente/visitas/recoger')->assertOk()
                ->assertJsonPath('orden.puerta', $puerta)->json('orden');
            $this->postJson('/api/control-acceso/agente/visitas/'.$orden['id'].'/resultado', ['estado' => 'aceptada'])->assertOk();
        }
        $this->postJson('/api/control-acceso/agente/visitas/recoger')->assertOk()->assertJsonPath('orden', null);
    }

    public function test_vencimiento_al_cambiar_el_dia_y_cancelacion_de_orden_pendiente(): void
    {
        $pase = $this->pase();
        Sanctum::actingAs($this->vigilante);
        $data = ['codigo' => $pase['codigo'], 'sentido' => 'entrada'];
        $this->postJson('/api/visitas/autorizar', $data)->assertAccepted();
        Sanctum::actingAs($this->residente);
        $this->deleteJson('/api/visitas/pases/'.$pase['id'])->assertOk();
        Sanctum::actingAs($this->vigilante);
        $this->postJson('/api/visitas/autorizar', $data)->assertGone();
        $this->withToken($this->llave)->postJson('/api/control-acceso/agente/visitas/recoger')->assertOk()->assertJsonPath('orden', null);

        $nuevo = $this->pase();
        $this->travelTo(CarbonImmutable::parse('2026-12-24 00:00:00', 'America/Mexico_City'));
        Sanctum::actingAs($this->vigilante);
        $this->postJson('/api/visitas/autorizar', ['codigo' => $nuevo['codigo'], 'sentido' => 'salida'])->assertGone();
    }

    public function test_una_orden_reclamada_sin_resultado_queda_incierta(): void
    {
        $pase = $this->pase();
        Sanctum::actingAs($this->vigilante);
        $data = ['codigo' => $pase['codigo'], 'sentido' => 'entrada'];
        $this->postJson('/api/visitas/autorizar', $data)->assertAccepted();
        $this->withToken($this->llave)->postJson('/api/control-acceso/agente/visitas/recoger')->assertOk()->assertJsonPath('orden.puerta', 1);
        $this->travel(26)->seconds();
        $this->postJson('/api/control-acceso/agente/visitas/recoger')->assertOk()->assertJsonPath('orden', null);
        $this->postJson('/api/visitas/consultar', ['codigo' => $pase['codigo']])->assertOk()->assertJsonPath('sentidos.entrada', 'incierta');
        $this->postJson('/api/visitas/autorizar', $data)->assertConflict();
    }
}
