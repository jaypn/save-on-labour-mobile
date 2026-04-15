
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export default function Index() {
const [session, setSession] = useState<any>(null);
const [loading, setLoading] = useState(true);

useEffect(() => {
checkSession();
}, []);

async function checkSession() {
const { data } = await supabase.auth.getSession();
setSession(data.session);
setLoading(false);
}

if (loading) return null;

if (session) {
return <Redirect href="/(tabs)" />;
}

return <Redirect href="/login" />;
}