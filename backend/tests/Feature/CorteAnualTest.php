<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CorteAnualTest extends TestCase
{
    private const URL = '/api/cortes-anuales/2026';

    protected function setUp(): void
    {
        parent::setUp();
        foreach ([
            '2026_01_01_000000_create_all_tables',
            '2026_04_19_195934_add_uuid_to_main_tables',
            '2026_04_23_074643_create_audit_logs_table',
            '2026_12_22_060000_create_cortes_anuales',
        ] as $migration) {
            (require database_path("migrations/$migration.php"))->up();
        }
        Carbon::setTestNow('2026-12-22 17:00:00 UTC');
        Sanctum::actingAs(User::factory()->create(['role' => 'admin', 'name' => 'Tesorería']));
        DB::table('vecinos')->insert(['id' => 1, 'nombre' => 'Óscar Ruiz', 'calle' => 'Plaza Fresno', 'numero_casa' => '2']);
        DB::table('tags')->insert(['id' => 1, 'codigo' => '12345']);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_source_movements_follow_collection_dates_and_local_tag_boundaries(): void
    {
        $this->pago('2026-01-01', '2025-12', 280);
        $this->pago('2026-12-22', '2027-01', 300);
        $this->pago('2026-12-22', '2026-10', 330, 'extraordinario');
        $this->pago('2026-12-23', '2026-12', 500);
        $this->pago('2025-12-31', '2026-01', 500);
        DB::table('tag_sales')->insert([
            ['tag_id' => 1, 'sold_at' => '2026-01-01 05:59:59', 'price' => 900],
            ['tag_id' => 1, 'sold_at' => '2026-01-01 06:00:00', 'price' => 150.25],
            ['tag_id' => 1, 'sold_at' => '2026-12-23 05:59:59', 'price' => 150.01],
            ['tag_id' => 1, 'sold_at' => '2026-12-23 06:00:00', 'price' => 900],
        ]);

        $this->getJson(self::URL)->assertOk()
            ->assertJsonPath('hasta', '2026-12-22')
            ->assertJsonPath('resumen.total.registrado', 121026)
            ->assertJsonPath('resumen.total.conceptos.especial', 30000)
            ->assertJsonPath('resumen.total.conceptos.extraordinario', 33000)
            ->assertJsonPath('resumen.total.conceptos.tag', 30026);
        $this->getJson(self::URL.'/movimientos?mes=12&buscar=oscar')->assertOk()->assertJsonPath('total', 2);
        $this->getJson(self::URL.'/movimientos?mes=12&concepto=tag&buscar=12345')->assertOk()
            ->assertJsonPath('filas.0.fecha', '2026-12-22')->assertJsonPath('total', 1);
        $this->assertDatabaseCount('cortes_anuales', 0);
    }

    public function test_adjust_revert_close_and_reopen_keep_the_original_closure(): void
    {
        $pago = $this->pago('2026-12-22', '2026-12', 280);
        $this->guardar(0, 27500);
        $this->postJson(self::URL.'/ajustes', [
            'revision' => 1, 'fecha' => '2026-12-22', 'centavos' => -500, 'motivo' => 'Devolución', 'referencia' => 'Recibo 12',
        ])->assertOk();
        $corte = $this->getJson(self::URL)->assertJsonPath('resumen.total.diferencia', 0)->json();
        $ajuste = $corte['ajustes'][0]['id'];
        $this->postJson(self::URL."/ajustes/$ajuste/revertir", ['revision' => 2, 'motivo' => 'Comprobante cancelado'])->assertOk();
        $this->postJson(self::URL."/ajustes/$ajuste/revertir", ['revision' => 3, 'motivo' => 'Otra vez'])->assertConflict();
        $this->postJson(self::URL.'/cerrar', ['revision' => 3, 'huella' => $corte['huella'], 'firma' => 'Administración'])
            ->assertUnprocessable()->assertJsonValidationErrors('motivo');
        $this->postJson(self::URL.'/cerrar', [
            'revision' => 3, 'huella' => $corte['huella'], 'firma' => 'Administración', 'motivo' => 'Faltante documentado',
        ])->assertOk();
        $this->putJson(self::URL, ['revision' => 4, 'hasta' => '2026-12-22', 'comprobado_centavos' => 28100])->assertConflict();

        DB::table('pagos')->where('id', $pago)->update(['cantidad' => 300]);
        $this->getJson(self::URL)->assertJsonPath('cambios_posteriores', true)
            ->assertJsonPath('resumen.total.registrado', 28000)->assertJsonPath('resumen.total.diferencia', -500);
        $this->getJson(self::URL.'/movimientos?mes=12')->assertJsonPath('filas.0.centavos', 28000);

        $this->postJson(self::URL.'/reabrir', ['revision' => 4, 'motivo' => 'Se corrigió un recibo'])->assertOk();
        $this->getJson(self::URL)->assertJsonPath('cierre', null)->assertJsonPath('resumen.total.registrado', 30000)
            ->assertJsonPath('eventos.1.datos.resumen.total.registrado', 28000);
    }

    public function test_payment_correction_preserves_legacy_amount_and_audits_the_change(): void
    {
        $id = $this->pago('2026-12-22', '2026-12', 512.31, meses: 2);
        $this->pago('2026-11-20', '2026-11', 280);
        $this->guardar(0, 51231);
        $fila = $this->getJson(self::URL.'/movimientos?mes=12')->json('filas.0');
        $huellaAnual = $this->getJson(self::URL)->json('huella');
        $datos = [
            'revision' => 1, 'fecha' => '2026-12-20', 'mes' => '2026-12',
            'tipo' => 'ordinario', 'motivo' => 'Fecha cotejada', 'huella' => $fila['huella'],
        ];
        $this->patchJson(self::URL."/pagos/$id", [...$datos, 'mes' => '2026-11'])
            ->assertUnprocessable()->assertJsonValidationErrors('mes');
        $this->patchJson(self::URL."/pagos/$id", [...$datos, 'tipo' => 'extraordinario'])
            ->assertUnprocessable()->assertJsonValidationErrors('cuota_base');
        $this->patchJson(self::URL."/pagos/$id", [...$datos, 'huella' => str_repeat('0', 64)])->assertConflict();
        $this->patchJson(self::URL."/pagos/$id", $datos)->assertOk();
        $this->assertDatabaseHas('pagos', ['id' => $id, 'cantidad' => 512.31, 'meses_pagados' => 2]);
        $this->getJson(self::URL.'/movimientos?mes=12')->assertJsonPath('filas.0.fecha', '2026-12-20');
        $this->assertDatabaseHas('audit_logs', ['modelo_id' => $id, 'accion' => 'updated', 'modelo' => 'Pago']);
        $this->getJson(self::URL)->assertJsonPath('eventos.0.datos.anterior.fecha', '2026-12-22')
            ->assertJsonPath('eventos.0.datos.nuevo.fecha', '2026-12-20');
        $this->postJson(self::URL.'/cerrar', ['revision' => 2, 'huella' => $huellaAnual, 'firma' => 'Administración'])
            ->assertConflict();
    }

    public function test_versions_cutoff_and_access_are_enforced(): void
    {
        $this->putJson(self::URL, ['revision' => 0, 'hasta' => '2026-12-23', 'comprobado_centavos' => null])
            ->assertUnprocessable()->assertJsonValidationErrors('hasta');
        $this->guardar(0, 0);
        $this->putJson(self::URL, ['revision' => 0, 'hasta' => '2026-12-22', 'comprobado_centavos' => 1])->assertConflict();
        $this->postJson(self::URL.'/ajustes', [
            'revision' => 1, 'fecha' => '2026-12-22', 'centavos' => 100, 'motivo' => 'Efectivo entregado', 'referencia' => 'Recibo 20',
        ])->assertOk();
        $this->putJson(self::URL, ['revision' => 2, 'hasta' => '2026-12-21', 'comprobado_centavos' => 0])
            ->assertUnprocessable()->assertJsonValidationErrors('hasta');
        $this->getJson('/api/cortes-anuales/2027')->assertNotFound();
        Sanctum::actingAs(User::factory()->create(['role' => 'capturista']));
        $this->getJson(self::URL)->assertForbidden();
        $this->patchJson(self::URL.'/pagos/1', [])->assertForbidden();
        $this->postJson(self::URL.'/cerrar', [])->assertForbidden();
        $this->getJson(self::URL.'/movimientos?mes=12')->assertForbidden();
    }

    private function guardar(int $revision, ?int $comprobado): void
    {
        $this->putJson(self::URL, [
            'revision' => $revision, 'hasta' => '2026-12-22', 'comprobado_centavos' => $comprobado,
        ])->assertOk();
    }

    private function pago(string $fecha, string $mes, float $importe, string $tipo = 'ordinario', int $meses = 1): int
    {
        return DB::table('pagos')->insertGetId([
            'vecino_id' => 1, 'fecha_de_cobro' => $fecha, 'mes' => $mes,
            'cantidad' => $importe, 'tipo' => $tipo, 'meses_pagados' => $meses,
        ]);
    }
}
