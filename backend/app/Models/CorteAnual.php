<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CorteAnual extends Model
{
    protected $table = 'cortes_anuales';
    protected $primaryKey = 'anio';
    public $incrementing = false;
    protected $guarded = [];

    protected $casts = [
        'anio' => 'integer',
        'comprobado_centavos' => 'integer',
        'revision' => 'integer',
        'cierre_id' => 'integer',
    ];

    public function eventos(): HasMany
    {
        return $this->hasMany(CorteAnualEvento::class, 'anio');
    }
}
