'use client';
import { useState, useEffect } from 'react';
import { toInternationalPhone, isValidPhone } from '@/lib/order/phone';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/context/OrderAuthContext';
import { customerLoginApi, customerRegisterApi } from '@/lib/order/api';
import toast from 'react-hot-toast';

type Tab = 'login' | 'register';

export default function LoginPage({ next }: { next?: string }) {
  const router = useRouter();
  const { login, isLoggedIn } = useAuth();
  const [tab, setTab] = useState<Tab>('login');
  const [loading, setLoading] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regPhone, setRegPhone] = useState('');

  const redirect = next ?? '/order';

  useEffect(() => {
    if (isLoggedIn) router.replace(redirect);
  }, [isLoggedIn, router, redirect]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) { toast.error('Please fill in all fields.'); return; }
    setLoading(true);
    try {
      const result = await customerLoginApi(email.trim(), password);
      const token = result?.data?.token ?? result?.token;
      const user = result?.data?.user ?? result?.user;
      if (!token) throw new Error('No token received.');
      // /auth/login is shared with staff/admin sign-in (same User table, role field only).
      // A staff email "succeeds" here but every customer-only endpoint afterwards 401s —
      // reject it here with a clear message instead of silently storing an unusable session.
      if (user?.role !== 'CUSTOMER') {
        toast.error('This email belongs to a staff account. Please use a customer account to order here.');
        return;
      }
      login({ token, user });
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
      router.replace(redirect);
    } catch (err: unknown) {
      const msg = extractApiError(err) ?? 'Login failed.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!regName || !regEmail || !regPassword || !regPhone.trim()) { toast.error('Please fill in all required fields.'); return; }
    if (!isValidPhone(regPhone)) { toast.error('Please enter a valid phone number, e.g. 07700 900000.'); return; }
    setLoading(true);
    try {
      await customerRegisterApi({
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        phone: toInternationalPhone(regPhone),
      });
      const loginResult = await customerLoginApi(regEmail.trim(), regPassword);
      const token = loginResult?.data?.token ?? loginResult?.token;
      const user = loginResult?.data?.user ?? loginResult?.user;
      if (!token) throw new Error('Registration succeeded but login failed.');
      login({ token, user });
      toast.success('Account created! Welcome.');
      router.replace(redirect);
    } catch (err: unknown) {
      const msg = extractApiError(err) ?? 'Registration failed.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-sm mx-auto ">
      <Link
        href="/order"
        className="inline-flex items-center gap-1.5 text-sm text-primary/60 hover:text-primary transition-colors mb-6"
      >
        <ArrowLeft size={16} />
        Back to menu
      </Link>

      <h1 className="text-2xl font-bold text-primary mb-1">Welcome</h1>
      <p className="text-sm text-primary/50 mb-6">Sign in to track orders and save your details.</p>

      <div className="flex bg-off-white rounded-2xl p-1 mb-6 border border-tan">
        {(['login', 'register'] as Tab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-2.5 text-sm font-bold rounded-xl transition-all ${
              tab === t ? 'text-white shadow-sm bg-accent' : 'text-primary/50 hover:text-primary'
            }`}
          >
            {t === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        ))}
      </div>

      {tab === 'login' ? (
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-primary mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="w-full border border-tan bg-white rounded-xl px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 text-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-primary mb-1">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                className="w-full border border-tan bg-white rounded-xl px-3 py-3 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 text-primary"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-primary/40 hover:text-primary transition-colors"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <Link href="/order/forgot-password" className="text-xs text-accent hover:text-accent-dark font-medium">
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full disabled:opacity-60 text-white font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-2 bg-accent hover:bg-accent-dark"
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : 'Sign In'}
          </button>

          <p className="text-center text-sm text-primary/60">
            No account?{' '}
            <button type="button" onClick={() => setTab('register')} className="text-accent font-medium hover:underline">
              Create one
            </button>
          </p>
        </form>
      ) : (
        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-primary mb-1">Full name *</label>
            <input
              type="text"
              value={regName}
              onChange={e => setRegName(e.target.value)}
              placeholder="Jane Smith"
              autoComplete="name"
              className="w-full border border-tan bg-white rounded-xl px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 text-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-primary mb-1">Email *</label>
            <input
              type="email"
              value={regEmail}
              onChange={e => setRegEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="w-full border border-tan bg-white rounded-xl px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 text-primary"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-primary mb-1">Password *</label>
            <div className="relative">
              <input
                type={showRegPassword ? 'text' : 'password'}
                value={regPassword}
                onChange={e => setRegPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                autoComplete="new-password"
                className="w-full border border-tan bg-white rounded-xl px-3 py-3 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 text-primary"
              />
              <button
                type="button"
                onClick={() => setShowRegPassword(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-primary/40 hover:text-primary transition-colors"
                aria-label={showRegPassword ? 'Hide password' : 'Show password'}
              >
                {showRegPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-primary mb-1">Phone *</label>
            <input
              type="tel"
              value={regPhone}
              onChange={e => setRegPhone(e.target.value)}
              placeholder="07700 900000"
              autoComplete="tel"
              className="w-full border border-tan bg-white rounded-xl px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent/40 text-primary"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full disabled:opacity-60 text-white font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-2 bg-accent hover:bg-accent-dark"
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : 'Create Account'}
          </button>

          <p className="text-center text-sm text-primary/60">
            Already have one?{' '}
            <button type="button" onClick={() => setTab('login')} className="text-accent font-medium hover:underline">
              Sign in
            </button>
          </p>
        </form>
      )}

      <div className="mt-6 pt-6 border-t border-tan text-center">
        <p className="text-xs text-primary/40 mb-2">Or continue without an account</p>
        <Link href={redirect} className="text-sm text-accent hover:text-accent-dark font-semibold">
          Continue as guest →
        </Link>
      </div>
    </div>
  );
}

type ApiErr = { response?: { data?: { error?: { message?: string }; message?: string } } };

function extractApiError(err: unknown): string | undefined {
  const e = err as ApiErr;
  return (
    e?.response?.data?.error?.message ??
    e?.response?.data?.message
  );
}
