<?php

namespace App\Console\Commands;

use App\Services\ControlAcceso\MonitorService;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Resend\Client;
use Resend\Transporters\HttpTransporter;
use Resend\ValueObjects\ApiKey;
use Resend\ValueObjects\Transporter\BaseUri;
use Resend\ValueObjects\Transporter\Headers;

class AlertControlAccess extends Command
{
    protected $signature = 'control-acceso:alertas {--configurar} {--agente=} {--correo=} {--remitente=onboarding@resend.dev} {--plantilla=} {--prueba : Envía un correo sin alterar incidentes} {--estado : Diagnóstico sin envío}';

    protected $description = 'Vigila desde el servidor los reportes de la Dell, Lecturas y Vigencias';

    private function problem(array $state, CarbonImmutable $now): ?string
    {
        if ($state['reporting_status'] !== 'reciente') {
            return 'El servidor no recibe reportes actuales de la Dell.';
        }
        $ok = $state['sdk']['last_ok_utc'] ?? null;
        if (! $ok || abs(CarbonImmutable::parse($ok, 'UTC')->diffInSeconds($now, false)) > 120
            || ! in_array($state['reader']['state'] ?? null, ['status_observed', 'catching_up'], true)) {
            return 'El lector de tags no confirma actividad normal. Las lecturas de Vigilancia y Horizonte pueden estar atrasadas.';
        }
        if ($state['vigencias_status'] !== 'correcto') {
            return 'Vigencias no confirma una sincronización correcta.';
        }

        return null;
    }

    public function handle(MonitorService $monitor): int
    {
        $path = storage_path('app/private/alertas-caseta.enc');
        $setup = $this->option('configurar');
        if ($setup) {
            $id = $this->option('agente');
            $email = $this->option('correo');
            $from = $this->option('remitente');
            $template = $this->option('plantilla');
        } elseif (is_file($path)) {
            $settings = json_decode(Crypt::decryptString(File::get($path)), true, 8, JSON_THROW_ON_ERROR);
            $template = $settings['template'] ?? null;
            ['id' => $id, 'email' => $email, 'from' => $from, 'token' => $token] = $settings;
        } else {
            $this->error('Falta configurar las alertas de caseta.');

            return self::FAILURE;
        }
        if (! Str::isUuid((string) $id)) {
            $this->error('Configura el identificador de la Dell.');

            return self::FAILURE;
        }
        $state = $monitor->states($id)['data'][0];
        $now = CarbonImmutable::now('UTC');
        $problem = $this->problem($state, $now);
        $this->line($problem ?? 'Reporte, lector y vigencias correctos.');
        if ($this->option('estado')) {
            return self::SUCCESS;
        }
        if (! filter_var($email, FILTER_VALIDATE_EMAIL) || ! filter_var($from, FILTER_VALIDATE_EMAIL)) {
            $this->error('Revisa las direcciones de correo.');

            return self::FAILURE;
        }
        if ($setup) {
            $token = trim((string) $this->secret('Clave de envío de Resend', false));
            if (! str_starts_with($token, 're_')) {
                return self::FAILURE;
            }
        }
        $key = 'caseta:alerta:'.hash('sha256', $id.'|'.$email);
        $incident = Cache::get($key);
        if ($setup || $this->option('prueba')) {
            $subject = 'Prueba de alertas';
            $body = $problem ?? 'La supervisión de Lecturas y Vigencias recibe datos actuales.';
        } elseif ($problem !== null) {
            if ($incident === null) {
                Cache::forever($key, ['since' => $now->timestamp, 'sent' => false, 'reason' => $problem]);

                return self::SUCCESS;
            }
            if (isset($incident['healthy'])) {
                unset($incident['healthy']);
                Cache::forever($key, $incident);
            }
            if ($incident['sent'] || $now->timestamp - $incident['since'] < 120) {
                return self::SUCCESS;
            }
            $subject = 'Falla en caseta';
            $body = $incident['reason'] ?? $problem;
        } elseif ($incident['sent'] ?? false) {
            if (! isset($incident['healthy'])) {
                Cache::forever($key, $incident + ['healthy' => $now->timestamp]);

                return self::SUCCESS;
            }
            if ($now->timestamp - $incident['healthy'] < 60) {
                return self::SUCCESS;
            }
            $subject = 'Servicio restablecido';
            $body = 'La Dell vuelve a reportar el lector y las vigencias en estado normal.';
        } else {
            if ($incident !== null) {
                Cache::forget($key);
            }

            return self::SUCCESS;
        }
        $test = $setup || $this->option('prueba');
        $stamp = $test ? $now->timestamp : ($incident['healthy'] ?? $incident['since']);
        $when = CarbonImmutable::createFromTimestamp($stamp, 'America/Mexico_City')->format('d/m/Y H:i');
        $message = ['from' => 'San Isidro <'.$from.'>', 'to' => [$email], 'subject' => 'San Isidro | '.$subject];
        if ($template) {
            $message['template'] = ['id' => $template, 'variables' => ['ESTADO' => $subject, 'DETALLE' => $body, 'HORA' => $when]];
        } else {
            $message['text'] = $body."\n\nSan Isidro · ".$when.' (hora de México)';
        }
        $dedupe = $test ? (string) Str::uuid() : hash('sha256', $key.'|'.$stamp.'|'.$subject);
        try {
            $transport = new HttpTransporter(
                app()->make(\GuzzleHttp\Client::class, ['config' => ['connect_timeout' => 5, 'timeout' => 12]]),
                BaseUri::from('api.resend.com'), Headers::withAuthorization(ApiKey::from($token))
            );
            $reply = (new Client($transport))->emails->send($message, ['idempotency_key' => $dedupe]);
            $messageId = $reply->id;
        } catch (\Exception $e) {
            $this->error('Resend no confirmó el correo. Código '.$e->getCode());

            return self::FAILURE;
        }
        if (! $messageId) {
            return self::FAILURE;
        }
        $this->info('Resend aceptó el envío '.$messageId);
        if ($setup) {
            File::ensureDirectoryExists(dirname($path), 0700);
            File::replace($path, Crypt::encryptString(json_encode(compact('id', 'email', 'from', 'token', 'template'), JSON_THROW_ON_ERROR)), 0600);
            $this->info('Alertas configuradas.');
        } elseif (! $this->option('prueba')) {
            if ($problem === null) {
                Cache::forget($key);
            } else {
                Cache::forever($key, ['since' => $incident['since'], 'sent' => true]);
            }
        }

        return self::SUCCESS;
    }
}
