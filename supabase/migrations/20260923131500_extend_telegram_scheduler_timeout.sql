do $$
declare
  existing_job bigint;
begin
  for existing_job in select jobid from cron.job where jobname = 'mt_eps_telegram_scheduler'
  loop
    perform cron.unschedule(existing_job);
  end loop;
end;
$$;

select cron.schedule(
  'mt_eps_telegram_scheduler',
  '* * * * *',
  $cron$
  select net.http_post(
    url := 'https://kxsqnwxvxodidwumdlkd.supabase.co/functions/v1/telegram-scheduler',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-scheduler-secret', (
        select secret_value
        from public.automation_private_config
        where key = 'telegram_scheduler_secret'
      )
    ),
    body := jsonb_build_object('source', 'pg_cron', 'requested_at', now()),
    timeout_milliseconds := 300000
  );
  $cron$
);
