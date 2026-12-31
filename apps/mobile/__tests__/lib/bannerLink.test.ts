import '../helpers/disable-expo-lazy-fetch';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { bannerTarget, openBannerTarget } from '@/lib/bannerLink';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));

describe('bannerTarget — where a home banner leads in the app', () => {
  test('store paths become the same screens the website opens', () => {
    expect(bannerTarget('/product/p1')).toEqual({ kind: 'screen', href: '/product/p1' });
    expect(bannerTarget('/catalog/list?categoryId=c1&subcategoryId=s2')).toEqual({
      kind: 'screen',
      href: { pathname: '/catalog/list', params: { categoryId: 'c1', subcategoryId: 's2' } },
    });
    expect(bannerTarget('/catalog/list?search=%D0%BE%D0%B1%D0%BE%D0%B8')).toEqual({
      kind: 'screen',
      href: { pathname: '/catalog/list', params: { search: 'обои' } },
    });
  });

  test('an outside address opens in the browser', () => {
    expect(bannerTarget('https://example.com/sale')).toEqual({ kind: 'web', url: 'https://example.com/sale' });
  });

  test('no link, or one the app cannot follow, makes the banner a plain picture', () => {
    expect(bannerTarget(null)).toBeNull();
    expect(bannerTarget('javascript:alert(1)')).toBeNull();
    expect(bannerTarget('/checkout')).toBeNull();
  });

  test('opening goes to the router or the browser', () => {
    openBannerTarget({ kind: 'screen', href: '/product/p1' });
    expect(router.push).toHaveBeenCalledWith('/product/p1');

    openBannerTarget({ kind: 'web', url: 'https://example.com/' });
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://example.com/');
  });
});
