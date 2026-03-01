# Freelancer Proje Takip

React + Supabase ile basit proje takip uygulamasi.

## Kurulum

1. Bagimliliklari yukleyin:

```bash
npm install
```

2. Ortam dosyasini hazirlayin:

```bash
cp .env.example .env
```

`.env` icine Supabase degerlerinizi girin.

3. Gelistirme sunucusunu baslatin:

```bash
npm run dev
```

## Supabase SQL

Asagidaki SQL'i Supabase SQL Editor'de calistirin:

```sql
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  client text not null,
  start_date date not null,
  end_date date not null,
  status text not null check (status in ('beklemede', 'devam', 'tamamlandi')),
  created_at timestamptz not null default now()
);

alter table public.projects enable row level security;

create policy "Users can view own projects"
  on public.projects
  for select
  using (auth.uid() = user_id);

create policy "Users can insert own projects"
  on public.projects
  for insert
  with check (auth.uid() = user_id);

create policy "Users can update own projects"
  on public.projects
  for update
  using (auth.uid() = user_id);
```

## Ozellikler

- Dashboard: aktif proje, 7 gun icindeki yaklasan teslim, tamamlanan sayisi
- Proje ekleme: isim, musteri, baslangic, bitis, durum
- Filtreleme: durum + musteri
- Durum guncelleme: tablo icinden
- Authentication: Supabase e-posta/sifre giris
