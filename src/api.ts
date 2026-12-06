// Chooses the back end: Supabase when the two public environment variables are set, otherwise local mock data.
import { mockApi, type Api } from './data';
import { createSupabaseApi } from './supabaseApi';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const usingSupabase = !!(url && key);
export const api: Api = usingSupabase ? createSupabaseApi(url as string, key as string) : mockApi;
