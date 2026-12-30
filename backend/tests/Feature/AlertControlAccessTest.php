<?php

namespace Tests\Feature;

use App\Services\ControlAcceso\MonitorService;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\Psr7\Response;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Tests\TestCase;

class AlertControlAccessTest extends TestCase
{
    private array $state;

    private MockHandler $handler;

    protected function setUp(): void
    {
        parent::setUp();
        $tmp = sys_get_temp_dir().'/alertas-'.Str::uuid();
        $this->app->useStoragePath($tmp);
        $this->beforeApplicationDestroyed(fn () => File::deleteDirectory($tmp));
        config(['cache.default' => 'array', 'app.key' => 'base64:'.base64_encode(random_bytes(32))]);
        $this->handler = new MockHandler;
        foreach (range(1, 5) as $i) {
            $this->handler->append(new Response(200, ['Content-Type' => 'application/json'], json_encode(['id' => 'test-'.$i])));
        }
        $this->app->bind(Client::class, fn () => new Client(['handler' => $this->handler]));
        $this->state = ['reporting_status' => 'reciente', 'vigencias_status' => 'correcto',
            'reader' => ['state' => 'status_observed'], 'sdk' => ['last_ok_utc' => now()->toISOString()]];
        $this->mock(MonitorService::class)->shouldReceive('states')->andReturnUsing(fn () => ['data' => [$this->state]]);
    }

    private function configure(): void
    {
        $this->artisan('control-acceso:alertas --configurar --agente=10000000-0000-4000-8000-000000000001 --correo=admin@example.org --plantilla=caseta-san-isidro')
            ->expectsQuestion('Clave de envío de Resend', 're_simulada')->assertSuccessful();
        $this->assertStringNotContainsString('re_simulada', File::get(storage_path('app/private/alertas-caseta.enc')));
    }

    private function tick(int $seconds = 0): void
    {
        $this->travel($seconds)->seconds();
        $this->artisan('control-acceso:alertas')->assertSuccessful();
    }

    public function test_paused_then_stable_recovery(): void
    {
        $this->configure();
        $this->tick();
        $this->state['reader']['state'] = 'paused';
        $this->tick();
        $this->tick(60);
        $this->tick(61);
        $this->tick(60);
        $this->state['reader']['state'] = 'status_observed';
        $this->state['sdk']['last_ok_utc'] = now()->toISOString();
        $this->tick();
        $this->tick(61);
        $this->tick();
        $this->assertCount(2, $this->handler);
        $request = $this->handler->getLastRequest();
        $this->assertSame('https://api.resend.com/emails', (string) $request->getUri());
        $this->assertTrue($request->hasHeader('Idempotency-Key'));
        $this->assertSame(['admin@example.org'], json_decode((string) $request->getBody(), true)['to']);
    }

    public function test_dell_offline_and_duplicate_suppression(): void
    {
        $this->configure();
        $this->state['reporting_status'] = 'sin_reporte_reciente';
        $this->tick();
        $this->tick(121);
        $this->tick(300);
        $this->assertCount(3, $this->handler);
    }

    public function test_no_traffic_and_short_pause_are_not_incidents(): void
    {
        $this->configure();
        $this->state['reader']['state'] = 'paused';
        $this->tick();
        $this->state['reader']['state'] = 'status_observed';
        $this->tick(61);
        $this->state['sdk']['last_ok_utc'] = now()->addHour()->toISOString();
        $this->tick(3600);
        $this->assertCount(4, $this->handler);
    }

    public function test_stale_sdk_despite_recent_reports(): void
    {
        $this->configure();
        $this->tick(125);
        $this->tick(125);
        $this->assertCount(3, $this->handler);
    }

    public function test_rejected_setup_does_not_activate(): void
    {
        $this->handler->reset();
        $this->handler->append(new Response(403, ['Content-Type' => 'application/json'], '{"name":"validation_error","message":"rejected","statusCode":403}'));
        $this->artisan('control-acceso:alertas --configurar --agente=10000000-0000-4000-8000-000000000001 --correo=admin@example.org')
            ->expectsQuestion('Clave de envío de Resend', 're_simulada')->assertFailed();
        $this->assertFileDoesNotExist(storage_path('app/private/alertas-caseta.enc'));
    }

    public function test_missing_settings_do_not_send(): void
    {
        $this->artisan('control-acceso:alertas --prueba')->assertFailed();
        $this->assertCount(5, $this->handler);
    }
}
