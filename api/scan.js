export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Metode tidak diizinkan" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY belum dipasang di pengaturan server Vercel." });
  }

  try {
    const { imageBase64, mimeType, mode, members } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: "Gambar tidak ditemukan." });
    }

    const today = new Date().toISOString().split("T")[0];
    const promptText =
      mode === "transfer_kas"
        ? `Analisis bukti transfer bank/e-wallet berikut untuk pembayaran iuran kas HMRI.
Cocokkan nama pengirim atau berita transfer dengan salah satu nama dari daftar pengurus berikut: ${JSON.stringify(members || [])}.
Balas HANYA dalam format JSON murni tanpa markdown dengan struktur:
{"nama_anggota_cocok": "nama persis dari daftar atau kosong jika tidak cocok", "tanggal_transfer": "YYYY-MM-DD (gunakan ${today} jika tidak terbaca)", "nominal": 20000, "metode_bank": "nama bank atau e-wallet"}`
        : `Analisis foto kuitansi/nota belanja hasil CamScanner berikut.
Ambil TOTAL AKHIR pembayaran (abaikan uang tunai/kembalian), tanggal transaksi, nama toko/penjual, dan pilih satu kategori paling sesuai dari: Kesekretariatan & ATK, Modal Badan Usaha, Konsumsi & Rapat, Realisasi Program Kerja, Operasional & Transport.
Balas HANYA dalam format JSON murni tanpa markdown dengan struktur:
{"tanggal": "YYYY-MM-DD (gunakan ${today} jika tidak terbaca)", "nominal": 0, "nama_toko": "nama toko/keterangan singkat", "kategori_saran": "salah satu kategori di atas"}`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { inline_data: { mime_type: mimeType || "image/jpeg", data: imageBase64 } },
                { text: promptText },
              ],
            },
          ],
          generationConfig: { responseMimeType: "application/json" },
        }),
      }
    );

    const result = await geminiRes.json();
    if (!geminiRes.ok) {
      return res.status(500).json({ error: result.error?.message || "Gagal memproses gambar di Gemini API" });
    }

    const rawText = result.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    return res.status(200).json(JSON.parse(rawText));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
