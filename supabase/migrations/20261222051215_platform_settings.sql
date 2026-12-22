-- 平台設定（SPEC 5.4）：整個平台只有一列，只有平台管理員看得到。
-- 寫入一律經過伺服器（service role），因為儲存前要先確認模型真的能評分。
create table public.platform_settings (
  id boolean primary key default true check (id),
  -- 空值代表使用環境變數 GEMINI_MODEL 的預設值
  grading_model text check (grading_model ~ '^[a-z0-9][a-z0-9.-]{0,99}$'),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.platform_settings default values;

revoke all on public.platform_settings from public, anon, authenticated;
grant all on public.platform_settings to service_role;
grant select on public.platform_settings to authenticated;

alter table public.platform_settings enable row level security;
create policy platform_settings_select on public.platform_settings for select to authenticated
using ((select public.is_platform_admin()));
