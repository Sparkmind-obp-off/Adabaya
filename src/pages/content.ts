export const PILLARS = [
  {
    id: "adab",
    number: "01",
    title: "Adab",
    description: "Menumbuhkan akhlak, etika, tanggung jawab, dan kepedulian dalam kehidupan sehari-hari.",
    detail: "Adab mendahului ilmu. Peserta dilatih menata niat, sikap terhadap guru dan sesama, kejujuran, serta tanggung jawab atas waktu dan amanah.",
  },
  {
    id: "ilmu",
    number: "02",
    title: "Ilmu",
    description: "Membangun pemahaman melalui pembelajaran yang terstruktur dan ditinjau oleh pendidik yang kompeten.",
    detail: "Materi disusun bertahap dalam jalur belajar. Konten keagamaan divalidasi oleh pendidik yang kompeten sebelum diterbitkan; AI hanya membantu penyusunan draf.",
  },
  {
    id: "amal",
    number: "03",
    title: "Amal",
    description: "Menghubungkan pengetahuan dengan praktik, refleksi, dan kebiasaan baik.",
    detail: "Setiap pelajaran mengajak peserta mempraktikkan satu hal kecil dan menuliskan refleksi singkat, sehingga ilmu tidak berhenti di kepala.",
  },
  {
    id: "daya",
    number: "04",
    title: "Daya",
    description: "Mengembangkan kemandirian, keterampilan bermanfaat, dan kontribusi positif.",
    detail: "Peserta diarahkan untuk mandiri belajar, menguasai keterampilan yang bermanfaat, dan berkontribusi bagi keluarga dan masyarakat.",
  },
] as const;

export const FAQ: Array<{ q: string; a: string }> = [
  {
    q: "Apakah ADABAYA pesantren formal?",
    a: "Bukan. ADABAYA adalah program pembelajaran digital nonformal di bawah MELLERBY. ADABAYA tidak mengklaim status pesantren formal, izin operasional pendidikan formal, ataupun akreditasi.",
  },
  {
    q: "Apakah materi keagamaan ditulis oleh AI?",
    a: "AI dapat membantu menyusun draf, merapikan struktur, dan membuat pertanyaan refleksi. Namun setiap materi yang berkaitan dengan keagamaan wajib ditinjau dan disetujui oleh pendidik yang kompeten sebelum terbit. AI tidak memberikan fatwa atau keputusan hukum keagamaan.",
  },
  {
    q: "Bagaimana jika saya bertanya soal hukum agama kepada asisten AI?",
    a: "Asisten akan menolak memberi keputusan hukum dan meneruskan pertanyaan Anda kepada pendidik manusia. Tanggapan pendidik akan muncul di notifikasi akun Anda.",
  },
  {
    q: "Apakah ada biaya?",
    a: "Selama tahap perintisan, program rintisan dapat diikuti tanpa biaya. Jika kelak ada program berbayar, informasinya akan diumumkan secara terbuka sebelum pendaftaran.",
  },
  {
    q: "Data apa yang dikumpulkan?",
    a: "Hanya data yang diperlukan: identitas akun (nama dan email melalui Clerk), program yang diikuti, progres, refleksi yang Anda tulis, dan riwayat percakapan dengan asisten. Anda dapat mengunduh atau menghapus data Anda kapan saja dari halaman Akun.",
  },
  {
    q: "Siapa pendidiknya?",
    a: "Profil pendidik akan diumumkan setelah proses kurasi selesai. ADABAYA tidak akan menampilkan nama pendidik sebelum yang bersangkutan benar-benar bergabung dan bersedia ditampilkan.",
  },
  {
    q: "Bisakah diakses dari ponsel?",
    a: "Ya. Seluruh halaman dirancang responsif untuk ponsel, tablet, dan desktop melalui peramban.",
  },
];

export const HOW_IT_WORKS = [
  { step: "1", title: "Buat akun", text: "Daftar dengan email atau akun Google. Verifikasi email dilakukan oleh Clerk, penyedia identitas kami." },
  { step: "2", title: "Setujui kebijakan privasi", text: "Sebelum belajar, Anda membaca dan menyetujui cara kami mengelola data Anda." },
  { step: "3", title: "Pilih program", text: "Telusuri katalog program yang tersusun menurut empat pilar: Adab, Ilmu, Amal, dan Daya." },
  { step: "4", title: "Belajar bertahap", text: "Ikuti jalur belajar, tandai pelajaran yang selesai, dan tulis refleksi singkat untuk setiap pelajaran." },
  { step: "5", title: "Didampingi AI dan manusia", text: "Asisten AI membantu navigasi dan kebiasaan belajar. Pertanyaan keagamaan dan hal sensitif diteruskan ke pendidik manusia." },
];
