import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../lib/auth';
import { errorMessage } from '../lib/queries';
import { Button, FieldError, Input } from '../components/ui';

const schema = z.object({
  name: z.string().min(2),
  email: z.string().min(1).email(),
  password: z.string().min(8),
  phone: z
    .string()
    .regex(/^\+?[0-9][0-9\s-]{6,19}$/)
    .optional()
    .or(z.literal('')),
});

type FormValues = z.infer<typeof schema>;

export function RegisterPage() {
  const { t } = useI18n();
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { name: '', email: '', password: '', phone: '' } });

  async function onSubmit(values: FormValues) {
    setError(null);
    try {
      await signUp({
        name: values.name,
        email: values.email,
        password: values.password,
        ...(values.phone ? { phone: values.phone } : {}),
      });
      navigate('/account', { replace: true });
    } catch (caught) {
      setError(errorMessage(caught, t('error.unknown')));
    }
  }

  return (
    <div className="page-shell flex justify-center py-12">
      <div className="w-full max-w-md">
        <h1 className="text-[26px] font-bold tracking-tight">{t('auth.register.title')}</h1>
        <p className="mt-2 text-[13.5px] text-ink-muted">{t('auth.register.subtitle')}</p>

        <form onSubmit={form.handleSubmit(onSubmit)} className="card mt-7 space-y-4 p-6" noValidate>
          <div>
            <label className="label" htmlFor="name">{t('auth.name')}</label>
            <Input id="name" autoComplete="name" invalid={Boolean(form.formState.errors.name)} {...form.register('name')} />
            <FieldError>{form.formState.errors.name ? t('validation.nameShort') : null}</FieldError>
          </div>

          <div>
            <label className="label" htmlFor="email">{t('auth.email')}</label>
            <Input id="email" type="email" autoComplete="email" invalid={Boolean(form.formState.errors.email)} {...form.register('email')} />
            <FieldError>{form.formState.errors.email ? t('validation.email') : null}</FieldError>
          </div>

          <div>
            <label className="label" htmlFor="phone">
              {t('auth.phone')} <span className="text-ink-faint">({t('common.optional')})</span>
            </label>
            <Input id="phone" inputMode="tel" autoComplete="tel" placeholder="+201012345678" invalid={Boolean(form.formState.errors.phone)} {...form.register('phone')} />
            <FieldError>{form.formState.errors.phone ? t('validation.phone') : null}</FieldError>
          </div>

          <div>
            <label className="label" htmlFor="password">{t('auth.password')}</label>
            <Input id="password" type="password" autoComplete="new-password" invalid={Boolean(form.formState.errors.password)} {...form.register('password')} />
            <FieldError>{form.formState.errors.password ? t('validation.passwordShort') : null}</FieldError>
          </div>

          {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-danger">{error}</p> : null}

          <Button type="submit" fullWidth loading={form.formState.isSubmitting}>
            {t('auth.registerCta')}
          </Button>

          <p className="text-center text-[13px] text-ink-muted">
            {t('auth.hasAccount')}{' '}
            <Link to="/login" className="link-underline text-ink">{t('nav.login')}</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
