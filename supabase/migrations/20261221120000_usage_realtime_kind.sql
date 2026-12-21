alter table public.usage drop constraint usage_kind_check;
alter table public.usage add constraint usage_kind_check check (kind in ('llm', 'tts', 'stt', 'image', 'realtime'));
