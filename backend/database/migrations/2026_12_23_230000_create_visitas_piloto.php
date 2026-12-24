<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('visita_pases', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('vecino_uuid')->index();
            $table->boolean('simulado')->default(true);
            $table->foreignId('emitido_por')->nullable()->constrained('users')->nullOnDelete();
            $table->string('nombre_emisor');
            $table->string('domicilio');
            $table->char('codigo_hash', 64)->unique();
            $table->text('codigo_cifrado');
            $table->dateTime('vence_at');
            $table->dateTime('cancelado_at')->nullable();
            $table->dateTime('created_at');
        });

        Schema::create('visita_ordenes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('pase_id')->constrained('visita_pases')->cascadeOnDelete();
            $table->foreignId('autorizado_por')->nullable()->constrained('users')->nullOnDelete();
            $table->uuid('agente_id')->nullable();
            $table->string('sentido', 7);
            $table->string('estado', 12);
            $table->dateTime('vence_at');
            $table->dateTime('created_at');
            $table->dateTime('resultado_at')->nullable();
            $table->unique(['pase_id', 'sentido']);
            $table->index(['agente_id', 'estado', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('visita_ordenes');
        Schema::dropIfExists('visita_pases');
    }
};
