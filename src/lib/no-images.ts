// Takes the place of Astro's image service, which this site does not use.
export const prerender = false;
export const GET = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
