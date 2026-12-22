<?php

namespace App\Services;

use App\Models\Pago;
use App\Models\TagSale;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

class IngresosCorteAnual
{
    public const ZONA = 'America/Mexico_City';
    public const CONCEPTOS = ['ordinario', 'especial', 'extraordinario', 'tag'];

    public function movimientos(int $anio, string $hasta): Collection
    {
        $desde = "$anio-01-01";
        $inicio = CarbonImmutable::parse($desde, self::ZONA)->utc()->toDateTimeString();
        $fin = CarbonImmutable::parse($hasta, self::ZONA)->addDay()->utc()->toDateTimeString();

        $pagos = $this->pagosDelPeriodo($anio, $hasta)
            ->with('vecino:id,nombre,calle,numero_casa')->get()
            ->map(fn (Pago $pago) => $this->pago($pago));

        $tags = TagSale::where('sold_at', '>=', $inicio)->where('sold_at', '<', $fin)
            ->with('tag:id,codigo')->get()->map(fn (TagSale $venta) => [
                'id' => $venta->id,
                'concepto' => 'tag',
                'fecha' => CarbonImmutable::parse($venta->getRawOriginal('sold_at'), 'UTC')
                    ->setTimezone(self::ZONA)->toDateString(),
                'centavos' => $this->centavos($venta->getRawOriginal('price')),
                'referencia' => 'Tag '.($venta->tag?->codigo ?? 'sin código'),
                'folio' => 'Venta #'.$venta->id,
            ]);

        return $pagos->toBase()->concat($tags)
            ->sortBy([['fecha', 'desc'], ['concepto', 'asc'], ['id', 'desc']])->values();
    }

    public function pagosDelPeriodo(int $anio, string $hasta): Builder
    {
        $diaSiguiente = CarbonImmutable::parse($hasta, self::ZONA)->addDay()->toDateString();

        return Pago::where('fecha_de_cobro', '>=', "$anio-01-01")->where('fecha_de_cobro', '<', $diaSiguiente);
    }

    public function pago(Pago $pago): array
    {
        $centavos = $this->centavos($pago->getRawOriginal('cantidad'));
        $concepto = match (true) {
            $pago->tipo === 'extraordinario' => 'extraordinario',
            $centavos === 28000 => 'ordinario',
            default => 'especial',
        };

        return [
            'id' => $pago->id,
            'concepto' => $concepto,
            'fecha' => $pago->fecha_de_cobro?->toDateString(),
            'centavos' => $centavos,
            'referencia' => $pago->vecino?->nombre ?? 'Vecino sin registro',
            'domicilio' => trim(($pago->vecino?->calle ?? '').' '.($pago->vecino?->numero_casa ?? '')),
            'folio' => 'Pago #'.$pago->id,
            'tipo' => $pago->tipo,
            'mes' => $pago->mes,
            'meses_pagados' => $pago->meses_pagados,
        ];
    }

    public function huella(mixed $datos): string
    {
        return hash('sha256', json_encode($datos, JSON_THROW_ON_ERROR));
    }

    public function resumen(string $hasta, Collection $movimientos, Collection $ajustes, ?int $comprobado): array
    {
        $base = [
            'registrado' => 0,
            'ajustes' => 0,
            'movimientos' => 0,
            'conceptos' => array_fill_keys(self::CONCEPTOS, 0),
        ];
        $meses = array_fill(1, (int) substr($hasta, 5, 2), $base);

        foreach ($movimientos as $movimiento) {
            $mes = (int) substr($movimiento['fecha'], 5, 2);
            $meses[$mes]['registrado'] += $movimiento['centavos'];
            $meses[$mes]['conceptos'][$movimiento['concepto']] += $movimiento['centavos'];
            $meses[$mes]['movimientos']++;
        }

        foreach ($ajustes as $ajuste) {
            $mes = (int) substr($ajuste['fecha'], 5, 2);
            $meses[$mes]['ajustes'] += $ajuste['centavos'];
        }

        $total = $base;
        foreach ($meses as $mes => &$fila) {
            $fila['mes'] = $mes;
            $fila['esperado'] = $fila['registrado'] + $fila['ajustes'];
            foreach (['registrado', 'ajustes', 'movimientos'] as $campo) {
                $total[$campo] += $fila[$campo];
            }
            foreach (self::CONCEPTOS as $concepto) {
                $total['conceptos'][$concepto] += $fila['conceptos'][$concepto];
            }
        }
        unset($fila);

        $total['esperado'] = $total['registrado'] + $total['ajustes'];
        $total['comprobado'] = $comprobado;
        $total['diferencia'] = $comprobado === null ? null : $comprobado - $total['esperado'];

        return ['total' => $total, 'meses' => array_values($meses)];
    }

    private function centavos(string|int|float $importe): int
    {
        // Las dos fuentes almacenan DECIMAL(8,2). A partir de aquí se opera en enteros.
        return (int) round((float) $importe * 100);
    }
}
