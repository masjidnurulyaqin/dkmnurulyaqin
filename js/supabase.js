// =========================================================================
// KONEKSI SUPABASE ONLINE
// =========================================================================

const SUPABASE_URL = "https://apdauutifcvjoxthxbob.supabase.co";

const SUPABASE_ANON_KEY = "sb_publishable_wMCJtEYOrCHipDDbCets2w_-sYEdztu";

window.SUPABASE_URL = SUPABASE_URL;
window.SUPABASE_ANON_KEY = SUPABASE_ANON_KEY;

const supabaseClient =
  window.supabase &&
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR-PROJECT-REF")
    ? window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
      )
    : null;

function isCloudReady() {
  return Boolean(supabaseClient);
}
