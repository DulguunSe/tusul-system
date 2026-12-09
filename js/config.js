/* Supabase холболт.
 * Хоёулаа хоосон бол өгөгдөл зөвхөн энэ хөтөч дээр хадгалагдана.
 * supabaseKey-д "anon" / "publishable" түлхүүрийг бичнэ — энэ нь нийтэд ил байхаар зохиогдсон түлхүүр.
 * Өгөгдлийг Row Level Security хамгаална (supabase/schema.sql). service_role / secret түлхүүрийг ЭНД БИЧИХГҮЙ. */
window.App = window.App || {};
window.App.config = {
  supabaseUrl: '',
  supabaseKey: '',
};
