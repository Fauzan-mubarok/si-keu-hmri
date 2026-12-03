export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Metode tidak diizinkan" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_API_KEY belum terbaca di server Vercel. Pastikan sudah disimpan di Environment Variables lalu Redeploy."
    });
  }

  try {
    const { imageBase64, mimeType, mode, members } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: "Gambar tidak terkirim ke server." });
    }

    const promptText =
      mode === "transfer_kas"
        ? `Analisis gambar bukti transfer bank / e-wallet berikut untuk iuran kas mahasiswa.
Daftar nama pengurus resmi: ${(members || []).join(", ")}.
Cocokkan nama pengirim / catatan berita transfer dengan salah satu nama di daftar pengurus tersebut (perhatikan kemiripan ejaan atau nama panggilan).
Kembalikan JSON dengan format persis:
{
  "nama_pengirim_asli": "nama yang tertera di bukti transfer",
  "nama_anggota_cocok": "nama persis dari daftar pengurus yang paling cocok, atau string kosong jika tidak ada yang cocok",
  "metode_bank": "nama bank atau e-wallet (misal BRI, BCA, Mandiri, DANA, ShopeePay, SeaBank, QRIS)",
  "tanggal_transfer": "YYYY-MM-DD atau null jika tidak terbaca",
  "nominal": 20000
}`
        : `Analisis gambar nota / kuitansi / bukti transaksi berikut untuk pembukuan organisasi mahasiswa.
Ekstrak informasi berikut ke dalam JSON dengan format persis:
{
  "tanggal": "YYYY-MM-DD (jika tahun tidak tertulis, gunakan 2026; jika tanggal tidak terbaca isi null)",
  "nominal": 0,
  "nama_toko": "nama toko, vendor, atau pihak terkait",
  "keterangan": "ringkasan singkat item transaksi",
  "jenis_arus": "Pengeluaran atau Pemasukan",
  "kategori_saran": "pilih salah satu paling sesuai: Kesekretariatan & ATK, Modal Badan Usaha, Konsumsi & Rapat, Realisasi Program Kerja, Operasional & Transport"
}`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: promptText },
                {
                  inline_data: {
                    mime_type: mimeType || "image/jpeg",
                    data: imageBase64
                  }
                }
              ]
            }
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1
          }
        })
      }
    );

    const result = await response.json();
    if (!response.ok) {
      const msg = result?.error?.message || "Gagal memanggil Gemini API";
      return res.status(response.status).json({ error: msg });
    }

    const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const cleanJsonText = rawText.replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(cleanJsonText);

    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message || "Terjadi kesalahan saat memindai gambar." });
  }
}
