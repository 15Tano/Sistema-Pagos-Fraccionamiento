<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cortes_anuales', function (Blueprint $table) {
            $table->unsignedSmallInteger('anio')->primary();
            $table->date('hasta');
            $table->unsignedBigInteger('comprobado_centavos')->nullable();
            $table->unsignedInteger('revision')->default(0);
            $table->unsignedBigInteger('cierre_id')->nullable();
            $table->timestamps();
        });

        Schema::create('corte_anual_eventos', function (Blueprint $table) {
            $table->id();
            $table->unsignedSmallInteger('anio');
            $table->foreign('anio')->references('anio')->on('cortes_anuales')->restrictOnDelete();
            $table->string('tipo', 30);
            $table->unsignedBigInteger('usuario_id');
            $table->string('usuario');
            $table->json('datos');
            $table->json('movimientos')->nullable();
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('corte_anual_eventos');
        Schema::dropIfExists('cortes_anuales');
    }
};
