-- Initial program catalogue (syllabus structure only).
-- Lesson materials are intentionally NOT seeded: every material must be authored or AI-drafted
-- and then approved by a reviewer through the approval queue before learners can see it.

INSERT OR IGNORE INTO programs (id, slug, title, summary, pillar, level, status) VALUES
 ('prg_adab_penuntut_ilmu', 'adab-penuntut-ilmu', 'Adab Penuntut Ilmu',
  'Program pembuka tentang menata niat, sikap belajar, dan tanggung jawab seorang penuntut ilmu dalam kehidupan sehari-hari.',
  'adab', 'pengenalan', 'published'),
 ('prg_kebiasaan_belajar', 'kebiasaan-belajar-bermakna', 'Kebiasaan Belajar yang Bermakna',
  'Membangun rutinitas belajar 20 menit sehari, mencatat, merefleksikan, dan mengamalkan satu hal kecil setiap hari.',
  'amal', 'pengenalan', 'published'),
 ('prg_daya_digital', 'daya-digital-bermanfaat', 'Daya Digital yang Bermanfaat',
  'Keterampilan digital dasar yang beradab: mengelola waktu layar, memeriksa informasi, dan berkarya secara bertanggung jawab.',
  'daya', 'pengenalan', 'published');

INSERT OR IGNORE INTO learning_paths (id, program_id, title, pillar, position) VALUES
 ('pth_adab_1', 'prg_adab_penuntut_ilmu', 'Menata niat dan sikap', 'adab', 1),
 ('pth_adab_2', 'prg_adab_penuntut_ilmu', 'Adab dalam keseharian', 'adab', 2),
 ('pth_kb_1', 'prg_kebiasaan_belajar', 'Fondasi rutinitas', 'ilmu', 1),
 ('pth_kb_2', 'prg_kebiasaan_belajar', 'Dari ilmu ke amal', 'amal', 2),
 ('pth_dd_1', 'prg_daya_digital', 'Literasi informasi', 'ilmu', 1),
 ('pth_dd_2', 'prg_daya_digital', 'Berkarya dan berkontribusi', 'daya', 2);

INSERT OR IGNORE INTO lessons (id, path_id, program_id, title, summary, pillar, position, duration_min) VALUES
 ('lsn_adab_niat', 'pth_adab_1', 'prg_adab_penuntut_ilmu', 'Mengapa niat didahulukan', 'Memahami peran niat sebagai titik awal belajar dan cara memperbaruinya.', 'adab', 1, 15),
 ('lsn_adab_guru', 'pth_adab_1', 'prg_adab_penuntut_ilmu', 'Sikap terhadap guru dan sumber ilmu', 'Menghormati guru, memilih sumber terpercaya, dan rendah hati dalam bertanya.', 'adab', 2, 15),
 ('lsn_adab_waktu', 'pth_adab_2', 'prg_adab_penuntut_ilmu', 'Amanah waktu', 'Melihat waktu sebagai amanah dan menyusun jadwal belajar yang realistis.', 'adab', 1, 15),
 ('lsn_adab_lisan', 'pth_adab_2', 'prg_adab_penuntut_ilmu', 'Menjaga lisan dan tulisan', 'Adab berbicara dan menulis, termasuk di ruang digital.', 'adab', 2, 15),
 ('lsn_kb_20menit', 'pth_kb_1', 'prg_kebiasaan_belajar', 'Rutinitas 20 menit', 'Merancang waktu, tempat, dan pemicu belajar harian yang konsisten.', 'ilmu', 1, 20),
 ('lsn_kb_catat', 'pth_kb_1', 'prg_kebiasaan_belajar', 'Mencatat untuk memahami', 'Teknik mencatat sederhana agar pelajaran mudah diulang.', 'ilmu', 2, 20),
 ('lsn_kb_refleksi', 'pth_kb_2', 'prg_kebiasaan_belajar', 'Menulis refleksi', 'Menghubungkan pelajaran dengan pengalaman pribadi lewat tiga pertanyaan refleksi.', 'amal', 1, 15),
 ('lsn_kb_amal', 'pth_kb_2', 'prg_kebiasaan_belajar', 'Satu amal kecil setiap hari', 'Memilih satu praktik kecil yang dapat dilakukan dan dievaluasi setiap hari.', 'amal', 2, 15),
 ('lsn_dd_cek', 'pth_dd_1', 'prg_daya_digital', 'Memeriksa sebelum membagikan', 'Langkah sederhana memeriksa kebenaran informasi sebelum menyebarkannya.', 'ilmu', 1, 20),
 ('lsn_dd_layar', 'pth_dd_1', 'prg_daya_digital', 'Mengelola waktu layar', 'Menata penggunaan gawai agar mendukung belajar dan keluarga.', 'adab', 2, 15),
 ('lsn_dd_karya', 'pth_dd_2', 'prg_daya_digital', 'Berkarya secara bertanggung jawab', 'Membuat konten bermanfaat dengan memperhatikan kejujuran dan hak orang lain.', 'daya', 1, 20),
 ('lsn_dd_kontribusi', 'pth_dd_2', 'prg_daya_digital', 'Rencana kontribusi pribadi', 'Menyusun satu rencana kecil untuk memberi manfaat dengan keterampilan yang dimiliki.', 'daya', 2, 20);
