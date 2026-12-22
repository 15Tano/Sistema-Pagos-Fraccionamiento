<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CorteAnualEvento extends Model
{
    protected $table = 'corte_anual_eventos';
    public const UPDATED_AT = null;
    protected $guarded = [];
    protected $hidden = ['movimientos'];
    protected $casts = ['datos' => 'array', 'movimientos' => 'array'];
}
