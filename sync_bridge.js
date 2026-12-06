import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const LOCAL_STATE_KEY = "dots_app_state_v1";
const LOCAL_API_KEY = "dots_gemini_api_key_v1";
const LOCAL_CLOUD_CFG = "dots_supabase_cfg_v1";

let supabaseClient = null;
let realtimeChannel = null;

export function saveApiKey(key) {
  localStorage.setItem(LOCAL_API_KEY, key.trim());
}

export function loadApiKey() {
  return localStorage.getItem(LOCAL_API_KEY) || "";
}

export function saveCloudConfig(cfg) {
  localStorage.setItem(LOCAL_CLOUD_CFG, JSON.stringify(cfg));
  supabaseClient = null;
}

export function loadCloudConfig() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_CLOUD_CFG) || "{}");
  } catch (_) {
    return {};
  }
}

function getSupabase() {
  const { url, anonKey } = loadCloudConfig();
  if (!url || !anonKey) return null;
  if (!supabaseClient) {
    supabaseClient = createClient(url.trim(), anonKey.trim());
  }
  return supabaseClient;
}

export async function loadInitialContext() {
  const sb = getSupabase();
  const { roomId = "iba-principal" } = loadCloudConfig();

  if (sb) {
    try {
      const { data, error } = await sb
        .from("dots_sync_state")
        .select("state_json")
        .eq("room_id", roomId)
        .maybeSingle();

      if (!error && data?.state_json) {
        localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(data.state_json));
        return data.state_json;
      }
    } catch (_) {}
  }

  const saved = localStorage.getItem(LOCAL_STATE_KEY);
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch (_) {}
  }

  const res = await fetch("./context_sync.json");
  return res.json();
}

export async function saveLocalContext(stateObj) {
  localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(stateObj));

  const sb = getSupabase();
  const { roomId = "iba-principal" } = loadCloudConfig();
  if (sb) {
    await sb.from("dots_sync_state").upsert(
      {
        room_id: roomId,
        state_json: stateObj,
        updated_at: new Date().toISOString()
      },
      { onConflict: "room_id" }
    );
  }
}

export function subscribeRealtimeState(onRemoteUpdate) {
  if (realtimeChannel) {
    realtimeChannel.unsubscribe();
    realtimeChannel = null;
  }

  const sb = getSupabase();
  const { roomId = "iba-principal" } = loadCloudConfig();
  if (!sb) return;

  realtimeChannel = sb
    .channel(`dots-room-${roomId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "dots_sync_state",
        filter: `room_id=eq.${roomId}`
      },
      (payload) => {
        const nextState = payload.new?.state_json;
        if (nextState) {
          localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(nextState));
          onRemoteUpdate(nextState);
        }
      }
    )
    .subscribe();
}

export function exportStateJson(stateObj) {
  return JSON.stringify(stateObj, null, 2);
}

export function importStateJson(jsonText) {
  const parsed = JSON.parse(jsonText);
  saveLocalContext(parsed);
  return parsed;
}