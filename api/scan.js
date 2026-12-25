export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Metode tidak diizinkan" });
  }

  // Hanya bendahara (admin) yang boleh memakai kuota AI
  try {
    const cek = await fetch("https://eihpneshwmciuzxksfnw.supabase.co/rest/v1/rpc/is_admin_hmri", {
      method: "POST",
      headers: {
        apikey: "sb_publishable_SvrFMRx7Vf-9DJxsFXKyQw_356xDvlb",
        Authorization: req.headers.authorization || "",
        "Content-Type": "application/json"
      }
    });
    if (cek.status === 404) {
      return res.status(500).json({ error: "Jalankan keamanan.sql di Supabase dulu." });
    }
    if (!cek.ok || (await cek.json()) !== true) {
      return res.status(401).json({ error: "Khusus admin. Silakan login ulang." });
    }
  } catch {
    return res.status(500).json({ error: "Gagal memeriksa login admin." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_API_KEY belum terbaca di Vercel."
    });
  }

  try {
    const { imageBase64, mimeType, mode, members } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: "Gambar tidak terkirim." });
    }

    const promptText =
      mode === "transfer_kas"
        ? `Analisis bukti transfer bank/e-wallet berikut untuk iuran kas mahasiswa.
Daftar nama pengurus resmi: ${(members || []).join(", ")}.
Kembalikan JSON persis:
{
  "nama_pengirim_asli": "nama pengirim di bukti transfer atau string kosong jika tidak terbaca",
  "nama_anggota_cocok": "nama persis dari daftar pengurus yang cocok, atau string kosong",
  "metode_bank": "nama bank/e-wallet",
  "tanggal_transfer": "YYYY-MM-DD atau null",
  "nominal": 20000
}`
        : `Analisis gambar nota / kuitansi berikut (bisa berupa cetakan kasir maupun tulisan tangan).
Jika tulisan tangan kurang jelas atau tidak terbaca, JANGAN mengarang angka—isi nominal dengan 0 atau string kosong agar pengguna bisa melengkapinya secara manual.
Kembalikan JSON persis:
{
  "tanggal": "YYYY-MM-DD (jika tahun tidak tertulis gunakan 2026; jika tidak terbaca isi null)",
  "nominal": 0,
  "nama_toko": "nama toko/pihak terkait atau string kosong",
  "keterangan": "ringkasan item transaksi jika terbaca, atau string kosong",
  "jenis_arus": "Pengeluaran atau Pemasukan",
  "kategori_saran": "pilih salah satu: Kesekretariatan & ATK, Modal Badan Usaha, Konsumsi & Rapat, Realisasi Program Kerja, Operasional & Transport"
}`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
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
      return res.status(response.status).json({ error: result?.error?.message || "Gagal memindai" });
    }

    const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const parsed = JSON.parse(rawText.replace(/```json|```/g, "").trim());
    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message || "Gagal membaca gambar" });
  }
}
