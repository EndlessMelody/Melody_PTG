-- Buckets deliberately have no anon/authenticated write policies.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('melody-private','melody-private',false,3000000,array['image/webp']),
       ('melody-public','melody-public',true,3000000,array['image/webp'])
on conflict(id) do nothing;
