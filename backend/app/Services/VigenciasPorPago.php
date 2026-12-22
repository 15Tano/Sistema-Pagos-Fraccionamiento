<?php

namespace App\Services;

use App\Models\Pago;
use App\Models\Vecino;
use Carbon\Carbon;

class VigenciasPorPago
{
    public function sincronizar(int $vecinoId): void
    {
        $vecino = Vecino::with('tags')->find($vecinoId);
        if (!$vecino || $vecino->tags->isEmpty()) {
            return;
        }

        $mesesPagados = Pago::where('vecino_id', $vecinoId)->distinct()->pluck('mes')->all();
        $mes = Carbon::now()->startOfMonth();
        $vencimiento = Carbon::now()->subDay()->endOfDay();

        for ($i = 0; $i < 12; $i++) {
            if (!in_array($mes->format('Y-m'), $mesesPagados)) {
                break;
            }
            $vencimiento = $mes->copy()->endOfMonth()->endOfDay();
            $mes->addMonth();
        }

        $zkService = app(ZkAccessService::class);
        foreach ($vecino->tags as $tag) {
            if (!empty($tag->codigo)) {
                $zkService->updateTagExpiration($tag->codigo, $vencimiento);
            }
        }
    }
}
