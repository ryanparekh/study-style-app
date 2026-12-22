-- Sharper logos for 9 employers (AlphaSights and Balyasny keep their file names, so only 7 need a database change) (the fetched icons were 48-96px and looked blurry). Only replaces the old fetched link,
-- so a logo you uploaded in the admin page is never overwritten.
update public.firms set logo_url = '/logos/amazon.svg' where lower(name) = lower('Amazon') and logo_url = '/logos/amazon.png';
update public.firms set logo_url = '/logos/citi.svg' where lower(name) = lower('Citi') and logo_url = '/logos/citi.png';
update public.firms set logo_url = '/logos/deloitte.svg' where lower(name) = lower('Deloitte') and logo_url = '/logos/deloitte.png';
update public.firms set logo_url = '/logos/hasbro.svg' where lower(name) = lower('Hasbro') and logo_url = '/logos/hasbro.png';
update public.firms set logo_url = '/logos/houlihan-lokey.svg' where lower(name) = lower('Houlihan Lokey') and logo_url = '/logos/houlihan-lokey.png';
update public.firms set logo_url = '/logos/st-james-s-place.svg' where lower(name) = lower('St James''s Place') and logo_url = '/logos/st-james-s-place.png';
update public.firms set logo_url = '/logos/pimco.svg' where lower(name) = lower('PIMCO') and logo_url = '/logos/pimco.png';
