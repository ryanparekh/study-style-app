-- Logo fixes after 013: EY gets a sharp SVG logo; CITIC CLSA's fetched icon was too small, so it uses the letter tile.
update public.firms set logo_url = '/logos/ey.svg' where lower(name) = 'ey' and (logo_url is null or logo_url = '/logos/ey.png');
update public.firms set logo_url = null where name = 'CITIC CLSA' and logo_url = '/logos/citic-clsa.png';
