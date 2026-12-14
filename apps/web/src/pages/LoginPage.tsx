import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { errorMessage } from '../lib/queries';
import { Button, FieldError, Input } from '../components/ui';

const schema = z.object({
  email: z.string().min(1).email(),
  password: z.string().min(1),
});

type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/account';

  async function onSubmit(values: FormValues) {
    setError(null);
    try {
      await signIn(values);
      navigate(redirectTo, { replace: true });
    } catch (caught) {
      setError(errorMessage(caught, t('error.invalidCredentials')));
    }
  }

  return (
    <div className="page-shell flex justify-center py-12">
      <div className="w-full max-w-md">
        <h1 className="text-[26px] font-bold tracking-tight">{t('auth.login.title')}</h1>
        <p className="mt-2 text-[13.5px] text-ink-muted">{t('auth.login.subtitle')}</p>

        <form onSubmit={form.handleSubmit(onSubmit)} className="card mt-7 space-y-4 p-6" noValidate>
          <div>
            <label className="label" htmlFor="email">{t('auth.email')}</label>
            <Input id="email" type="email" autoComplete="email" invalid={Boolean(form.formState.errors.email)} {...form.register('email')} />
            <FieldError>{form.formState.errors.email ? t('validation.email') : null}</FieldError>
          </div>

          <div>
            <label className="label" htmlFor="password">{t('auth.password')}</label>
            <Input id="password" type="password" autoComplete="current-password" invalid={Boolean(form.formState.errors.password)} {...form.register('password')} />
            <FieldError>{form.formState.errors.password ? t('validation.required') : null}</FieldError>
          </div>

          {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-danger">{error}</p> : null}

          <Button type="submit" fullWidth loading={form.formState.isSubmitting}>
            {t('auth.loginCta')}
          </Button>

          <p className="text-center text-[13px] text-ink-muted">
            {t('auth.noAccount')}{' '}
            <Link to="/register" className="link-underline text-ink">{t('nav.register')}</Link>
          </p>
        </form>

        <p className="mt-4 text-center text-[12.5px] text-ink-faint">{t('auth.guestNote')}</p>
      </div>
    </div>
  );
}
