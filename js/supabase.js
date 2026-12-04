
const SUPABASE_URL = "https://kszwustniwrfcffcrsle.supabase.co";

const SUPABASE_ANON_KEY =
    "sb_publishable_4URSziI2BFJxuCqBsrqKBQ_rKpJY4k9";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

window.supabaseClient = supabaseClient;

console.log("CLASS CAFE Supabase 연결 준비 완료!");
