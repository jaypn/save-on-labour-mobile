
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://egcgsjfjnygikixvqdlh.supabase.co";
const supabaseAnonKey = "sb_publishable_nYDiZHMdLEyqPpddeKtyEg_pJuZC746";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);