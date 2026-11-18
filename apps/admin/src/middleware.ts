import { NextRequest, NextResponse } from 'next/server';

const PUBLIC_PATHS = ['/login'];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public paths
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Check for access token in cookie or header
  // Note: in client-side auth, we rely on the client redirecting.
  // This middleware provides a server-side fallback.
  const token =
    request.cookies.get('accessToken')?.value ||
    request.headers.get('authorization');

  if (!token && !pathname.startsWith('/_next') && !pathname.startsWith('/favicon')) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  const response = NextResponse.next();

  // FFmpeg.wasm (video editor) needs cross-origin isolation on product admin routes.
  if (pathname === '/products' || pathname.startsWith('/products/')) {
    response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    response.headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api).*)'],
};
