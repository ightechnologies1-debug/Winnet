import { getViewer } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/Theme';
import { CartButton } from '@/components/cart/CartDrawer';
import { MobileNav } from '@/components/MobileNav';
import { LinkButton } from '@/components/ui';
import { NavLinks } from '@/components/NavLinks';
import { UserMenu } from '@/components/UserMenu';
import { InstallButton } from '@/components/AppInstall';

export const NAV: { href: string; label: string; wide?: boolean }[] = [
  { href: '/', label: 'Home' },
  { href: '/lotteries', label: 'Lotteries' },
  { href: '/mega-jackpot', label: 'Mega Jackpot' },
  { href: '/bid-challenge', label: 'Bid Challenge' },
  { href: '/cashback', label: 'Cashback' },
  { href: '/rewards', label: 'Rewards' },
  { href: '/winners', label: 'Winners' },
  { href: '/results', label: 'Results', wide: true },
  { href: '/how-it-works', label: 'How It Works' },
  { href: '/rules', label: 'Rules', wide: true },
];

export async function Header() {
  const [{ user, profile, roles }, settings] = await Promise.all([getViewer(), getSettings()]);
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-xl theme-fade">
      <div className="container flex h-14 items-center gap-2 sm:h-16 sm:gap-4">
        <Logo name={settings.site_name} />
        <NavLinks items={NAV} className="ml-4 hidden xl:flex" />
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <InstallButton />
          <ThemeToggle />
          <CartButton />
          {user ? (
            <UserMenu name={profile?.display_name || profile?.full_name || user.email || 'Account'} isStaff={roles.length > 0} />
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <LinkButton href="/login" variant="ghost" size="sm">Login</LinkButton>
              <LinkButton href="/register" size="sm">Register</LinkButton>
            </div>
          )}
          <MobileNav items={NAV} signedIn={Boolean(user)} isStaff={roles.length > 0} />
        </div>
      </div>
    </header>
  );
}
