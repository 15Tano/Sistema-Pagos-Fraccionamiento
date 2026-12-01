<?php

namespace Tests\Feature;

use App\Http\Controllers\DashboardController;
use Carbon\Carbon;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class DashboardPendientesTest extends TestCase
{
    public function test_dashboard_reports_only_the_december_fees_collected_in_the_rescheduled_session(): void
    {
        $this->crearTablas();

        DB::table('tags')->insert(['id' => 1, 'codigo' => 'Vendido']);
        DB::table('tag_sales')->insert(['tag_id' => 1, 'price' => 150, 'sold_at' => '2026-11-30']);
        DB::table('pagos')->insert([
            ['vecino_id' => 1, 'mes' => '2026-12', 'cantidad' => 280, 'fecha_de_cobro' => '2026-11-30'],
            ['vecino_id' => 2, 'mes' => '2026-12', 'cantidad' => 330, 'fecha_de_cobro' => '2026-11-30'],
            ['vecino_id' => 3, 'mes' => '2026-11', 'cantidad' => 280, 'fecha_de_cobro' => '2026-11-30'],
            ['vecino_id' => 4, 'mes' => '2027-01', 'cantidad' => 280, 'fecha_de_cobro' => '2026-11-30'],
            ['vecino_id' => 5, 'mes' => '2026-12', 'cantidad' => 500, 'fecha_de_cobro' => '2026-11-29'],
            ['vecino_id' => 6, 'mes' => '2026-12', 'cantidad' => 300, 'fecha_de_cobro' => '2026-12-02'],
            ['vecino_id' => 7, 'mes' => '2026-12', 'cantidad' => 280, 'fecha_de_cobro' => null],
        ]);

        $adelanto = ['mes' => '2026-12', 'fecha' => '2026-11-30', 'monto' => 610];
        $escenarios = [
            ['2026-11-29T23:59:00-06:00', '2026-11', 1820, null],
            ['2026-11-30T00:00:00-06:00', '2026-11', 1820, $adelanto],
            ['2026-11-30T18:00:00-06:00', '2026-12', 300, $adelanto],
            ['2026-12-15T12:00:00-06:00', '2026-12', 300, $adelanto],
            ['2027-01-01T00:00:00-06:00', '2027-01', 0, null],
        ];

        foreach ($escenarios as [$fecha, $mes, $totalDeCaja, $cobroAdelantado]) {
            $this->travelTo(Carbon::parse($fecha), function () use ($mes, $totalDeCaja, $cobroAdelantado) {
                $stats = (new DashboardController())->stats()->getData(true);

                $this->assertSame($mes, $stats['mes']);
                $this->assertSame($totalDeCaja, $stats['total_recaudado']);
                $this->assertSame($cobroAdelantado, $stats['cobro_adelantado']);
            });
        }
    }

    public function test_pending_residents_include_those_without_tags_and_exclude_current_month_payments(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-10-08 12:00:00'));
        try {
            $this->crearTablas();

            foreach ([1, 2, 3, 4, 5] as $id) {
                DB::table('vecinos')->insert(['id' => $id, 'nombre' => "Vecino $id", 'calle' => 'Plaza', 'numero_casa' => (string) $id]);
            }
            DB::table('tags')->insert([['id' => 1, 'codigo' => 'Vendido'], ['id' => 2, 'codigo' => 'Sin venta']]);
            DB::table('tag_vecino')->insert([['vecino_id' => 2, 'tag_id' => 1], ['vecino_id' => 5, 'tag_id' => 2]]);
            DB::table('tag_sales')->insert(['tag_id' => 1, 'price' => 150, 'sold_at' => '2026-10-08', 'created_at' => '2026-10-08']);
            DB::table('pagos')->insert([
                ['vecino_id' => 3, 'mes' => '2026-10', 'cantidad' => 280],
                ['vecino_id' => 4, 'mes' => '2026-09', 'cantidad' => 280],
                ['vecino_id' => 4, 'mes' => '2026-11', 'cantidad' => 280],
            ]);

            $stats = (new DashboardController())->stats()->getData(true);

            $this->assertEqualsCanonicalizing([1, 2, 4, 5], array_column($stats['morosos'], 'id'));
            $this->assertSame(4, $stats['vecinos_pendientes']);
            $this->assertSame(5, $stats['total_vecinos']);
            $this->assertSame(1, $stats['total_vecinos'] - $stats['vecinos_pendientes']);
        } finally {
            Carbon::setTestNow();
        }
    }

    private function crearTablas(): void
    {
        Schema::create('vecinos', function (Blueprint $table) {
            $table->id();
            $table->string('nombre');
            $table->string('calle');
            $table->string('numero_casa');
            $table->unsignedBigInteger('user_id')->nullable();
        });
        Schema::create('pagos', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('vecino_id');
            $table->string('mes');
            $table->decimal('cantidad', 8, 2);
            $table->date('fecha_de_cobro')->nullable();
            $table->timestamps();
        });
        Schema::create('tags', function (Blueprint $table) {
            $table->id();
            $table->string('codigo');
            $table->boolean('asignable_sin_venta')->default(false);
        });
        Schema::create('tag_vecino', function (Blueprint $table) {
            $table->unsignedBigInteger('vecino_id');
            $table->unsignedBigInteger('tag_id');
        });
        Schema::create('tag_sales', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('tag_id');
            $table->decimal('price', 8, 2);
            $table->dateTime('sold_at')->nullable();
            $table->timestamps();
        });
    }
}
