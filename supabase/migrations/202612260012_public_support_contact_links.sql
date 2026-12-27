create or replace function public.get_public_settings()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_strip_nulls(jsonb_build_object(
    'platformName', settings.value->'platformName',
    'supportEmail', settings.value->'supportEmail',
    'supportWhatsappLink', settings.value->'supportWhatsappLink',
    'supportTelegramLink', settings.value->'supportTelegramLink',
    'referralReward', settings.value->'referralReward',
    'withdrawalFeePercent', settings.value->'withdrawalFeePercent',
    'minimumWithdrawal', settings.value->'minimumWithdrawal',
    'processingTime', settings.value->'processingTime'
  )), '{}'::jsonb)
  from public.app_settings as settings
  where settings.key = 'general'
  limit 1;
$$;

revoke all on function public.get_public_settings() from public;
grant execute on function public.get_public_settings() to anon, authenticated;
