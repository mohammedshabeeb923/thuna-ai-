import React, { useState } from 'react';
import { User, Users, Ambulance, ArrowRight, Loader2 } from 'lucide-react';
import { ThunaLogo } from '@/components/ThunaLogo';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { Profile, UserRole } from '@/types/thuna';
import { loginWithDemoAccount } from '@/services/thunaApi';

const DEMO_ACCOUNTS: Array<{
  role: UserRole;
  title: string;
  subtitle: string;
  email: string;
  icon: typeof User;
}> = [
  {
    role: 'senior',
    title: 'Senior Citizen App',
    subtitle: 'Lakshmi Amma (ലക്ഷ്മി അമ്മ) • Kottayam',
    email: 'lakshmi.amma@thuna.demo',
    icon: User,
  },
  {
    role: 'family',
    title: 'Family Dashboard',
    subtitle: 'Rahul Nair • Son in Dubai',
    email: 'rahul.nair@thuna.demo',
    icon: Users,
  },
  {
    role: 'responder',
    title: 'Community Responder',
    subtitle: 'Bindu M. • Kudumbashree Rapid Unit #14',
    email: 'bindu.responder@thuna.demo',
    icon: Ambulance,
  },
];

export function LoginScreen({
  backendMode,
  onLoginSuccess,
}: {
  backendMode: 'supabase' | 'local-sqlite';
  onLoginSuccess: (profile: Profile) => void;
}) {
  const [email, setEmail] = useState('');
  const [loadingRole, setLoadingRole] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleDemoLogin = async (role: UserRole, demoEmail: string) => {
    setError('');
    setLoadingRole(role);
    try {
      const profile = await loginWithDemoAccount({ email: demoEmail, role });
      onLoginSuccess(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoadingRole(null);
    }
  };

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setError('');
    setLoadingRole('manual');
    try {
      const profile = await loginWithDemoAccount({ email: email.trim() });
      onLoginSuccess(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account not found. Try a demo account below.');
    } finally {
      setLoadingRole(null);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#0A0A0A] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-4xl space-y-8">
        {/* Hero Brand */}
        <div className="text-center space-y-3">
          <div className="mx-auto flex justify-center">
            <ThunaLogo size={56} />
          </div>
          <div className="space-y-1">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0A0A0A] font-malayalam">
              THUNA AI (തുണ)
            </h1>
            <p className="text-sm sm:text-base font-medium text-zinc-600">
              Prevent. Protect. Respond. Reassure. — Elder Safety Platform for Kerala
            </p>
          </div>
          <div className="flex justify-center">
            <Badge variant="muted">
              {backendMode === 'supabase'
                ? 'Persistence: Supabase PostgreSQL + Realtime'
                : 'Persistence: Local SQLite Database + Live Sync (Supabase Fallback)'}
            </Badge>
          </div>
        </div>

        {/* 3 Role Demo Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {DEMO_ACCOUNTS.map((acct) => {
            const Icon = acct.icon;
            const isLoading = loadingRole === acct.role;
            return (
              <Card
                key={acct.role}
                className="flex flex-col justify-between border-zinc-200 hover:border-black transition-colors"
              >
                <CardHeader>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-[#0A0A0A] mb-2">
                    <Icon className="h-5 w-5" />
                  </div>
                  <CardTitle>{acct.title}</CardTitle>
                  <CardDescription className="text-zinc-600">{acct.subtitle}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs font-mono text-zinc-500 break-all">{acct.email}</p>
                  <Button
                    className="w-full"
                    disabled={loadingRole !== null}
                    onClick={() => handleDemoLogin(acct.role, acct.email)}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Signing in...
                      </>
                    ) : (
                      <>
                        Log in as {acct.role}
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Manual Email Login */}
        <Card className="mx-auto max-w-md border-zinc-200">
          <CardHeader>
            <CardTitle className="text-sm">Or sign in with demo email</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleManualLogin} className="flex flex-col sm:flex-row gap-2">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="lakshmi.amma@thuna.demo"
                className="min-h-[44px]"
              />
              <Button
                type="submit"
                variant="outline"
                className="min-h-[44px] w-full sm:w-auto"
                disabled={loadingRole !== null || !email.trim()}
              >
                {loadingRole === 'manual' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign In'}
              </Button>
            </form>
            {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
