<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

// TODO: Lengkapi Model ini agar Member terhubung dengan Book.

class Member extends Model
{
    protected $fillable = ['name'];

    /**
     * TODO 3: Definisikan relasi hasMany ke Model Book.
     * Ingat: satu Member dapat meminjam banyak Book.
     *
     * Contoh format:
     * public function namaRelasi()
     * {
     *     return $this->hasMany(NamaModel::class);
     * }
     */
    
    public function books()
    {
        return $this->hasMany(Book::class);
    }
}
