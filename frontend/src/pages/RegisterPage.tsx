// =============================================================================
// CYBERSLEUTH AI - Register Page
// =============================================================================
// Premium split-screen registration (matches the sign-in page): brand visual
// with the 3D evidence sphere on the left, glass form card on the right.
// =============================================================================

import { useState, lazy, Suspense } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { useAuth } from '@/context/AuthContext'
import { Button } from '@/ui/Button'
import { Input } from '@/ui/Input'
const Brain3D = lazy(() => import('@/components/Brain3D'))
import { ArrowRight, ArrowLeft } from 'lucide-react'

const HERO_GRADIENT = {
  backgroundImage: 'linear-gradient(180deg, #FFFFFF 0%, #EAECF4 42%, #9AA3BA 100%)',
  WebkitBackgroundClip: 'text' as const,
  backgroundClip: 'text' as const,
  color: 'transparent' as const,
}

export function RegisterPage() {
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const { register: authRegister } = useAuth()
  const navigate = useNavigate()
  const { register, handleSubmit, formState: { errors } } = useForm<{
    full_name: string
    email: string
    password: string
    confirm_password: string
    role: string
    accept_terms: boolean
  }>()

  const onSubmit = async (data: {
    full_name: string
    email: string
    password: string
    confirm_password: string
    role: string
    accept_terms: boolean
  }) => {
    setIsLoading(true)
    setError(null)
    try {
      await authRegister({
        full_name: data.full_name,
        email: data.email,
        password: data.password,
        confirm_password: data.confirm_password,
        role: data.role as any,
      })
      // DashboardRouter picks the right dashboard for the role.
      navigate('/investigator', { replace: true })
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-16 lg:px-8">
      {/* backdrop: faint grid + violet / blue nebula */}
      <div className="hero-grid pointer-events-none absolute inset-0 opacity-40" />
      <div className="pointer-events-none absolute -left-40 top-1/4 h-[480px] w-[480px] rounded-full bg-primary-purple/20 blur-[130px]" />
      <div className="pointer-events-none absolute -right-32 bottom-0 h-[420px] w-[420px] rounded-full bg-primary-blue/15 blur-[120px]" />

      {/* decorative outlined squares */}
      <div className="pointer-events-none absolute right-[6%] top-[12%] hidden h-20 w-20 rounded-3xl border border-primary-purple/40 bg-primary-purple/5 xl:block" />
      <div className="pointer-events-none absolute bottom-[16%] left-[5%] hidden h-16 w-16 rounded-2xl border border-white/10 bg-white/5 xl:block" />

      {/* back home */}
      <Link
        to="/"
        className="absolute left-4 top-4 z-20 flex items-center gap-1.5 rounded-full border border-white/10 bg-black/60 px-4 py-2 text-[13px] font-medium text-white/75 backdrop-blur transition-colors hover:text-white"
      >
        <ArrowLeft size={14} /> Home
      </Link>

      <div className="relative z-10 grid w-full max-w-6xl items-center gap-10 lg:grid-cols-2 lg:gap-14">
        {/* ------------------------------------------- left: brand visual */}
        <div className="hidden lg:flex lg:flex-col lg:items-center lg:text-center">
          {/* merged 3D composition: text behind, brain middle, text weave in front */}
          <div className="w-full">
            <div className="relative">
              <h1
                className="relative z-10 font-display text-[clamp(1.75rem,2.6vw,2.75rem)] font-extrabold uppercase leading-[0.95] tracking-tight"
                style={{ ...HERO_GRADIENT, filter: 'drop-shadow(0 10px 34px rgba(137,87,255,0.3))' }}
              >
                Investigate deeper.
                <br />
                Discover More
              </h1>

              {/* brain overlapping the headline */}
              <div className="absolute left-1/2 top-[44%] z-20 w-[460px] -translate-x-1/2">
                <div className="relative z-20">
                  <Suspense
                    fallback={
                      <div
                        className="aspect-[4/3] w-full animate-glow-breathe rounded-[42%] bg-primary-purple/30 blur-2xl"
                        aria-hidden="true"
                      />
                    }
                  >
                    <Brain3D />
                  </Suspense>
                </div>
              </div>

              {/* headline weave in front of the brain */}
              <h1
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30 font-display text-[clamp(1.75rem,2.6vw,2.75rem)] font-extrabold uppercase leading-[0.95] tracking-tight"
                style={{
                  ...HERO_GRADIENT,
                  filter: 'drop-shadow(0 10px 34px rgba(137,87,255,0.3))',
                  clipPath: 'inset(58% 0 0 0)',
                  WebkitClipPath: 'inset(58% 0 0 0)',
                }}
              >
                Investigate deeper.
                <br />
                Discover More
              </h1>
            </div>

            {/* reserve the space the brain takes below the headline */}
            <div className="h-[410px]" aria-hidden="true" />
          </div>

          <p className="mt-2 max-w-md text-sm leading-relaxed text-text-secondary">
            Create your investigator profile and open the seeded forensic workspace instantly.
          </p>
        </div>

        {/* ------------------------------------------- right: register card */}
        <div className="mx-auto w-full max-w-md">
          {/* brand header */}
          <div className="mb-6 flex items-center gap-3 lg:justify-end">
            <img
              src="/synora-logo.png"
              alt="Synora AI logo"
              className="h-11 w-11 rounded-xl object-cover shadow-[0_0_22px_rgba(137,87,255,0.55)]"
            />
            <div>
              <h2 className="text-lg font-bold text-text-main">
                Synora<span className="text-[#B79CFF]"> AI</span>
              </h2>
              <p className="text-xs uppercase tracking-[0.16em] text-text-secondary">The Cyber Sigil</p>
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-[0_30px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-8">
            <h3 className="text-xl font-bold text-text-main">Register</h3>
            <p className="mt-1 text-sm text-text-secondary">Create your investigator profile</p>

            <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
              {error && (
                <div className="rounded-lg border border-error/30 bg-error/10 p-3 text-sm text-error">
                  {error}
                </div>
              )}

              <Input
                label="Full Name"
                placeholder="Jane Investigator"
                autoComplete="name"
                {...register('full_name')}
                error={errors.full_name?.message}
              />

              <Input
                label="Email Address"
                type="email"
                placeholder="jane@agency.gov"
                autoComplete="username"
                {...register('email')}
                error={errors.email?.message}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Password"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  {...register('password')}
                  error={errors.password?.message}
                />
                <Input
                  label="Confirm Password"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  {...register('confirm_password')}
                  error={errors.confirm_password?.message}
                />
              </div>

              <div className="flex items-start gap-2">
                <input
                  id="terms"
                  type="checkbox"
                  className="checkbox"
                  {...register('accept_terms')}
                />
                <label htmlFor="terms" className="text-sm text-text-secondary">
                  I accept the terms of service and privacy policy
                </label>
                {errors.accept_terms && (
                  <p className="ml-6 mt-1 text-xs text-error">Required</p>
                )}
              </div>

              <Button
                type="submit"
                className="w-full !rounded-full bg-gradient-to-r from-primary-purple to-[#6C4BE8] py-3 text-white shadow-[0_0_24px_rgba(137,87,255,0.45)] hover:shadow-[0_0_36px_rgba(137,87,255,0.7)]"
                disabled={isLoading}
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <LoadingSpinnerInline size="sm" /> Creating account...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    Create Account <ArrowRight size={16} />
                  </span>
                )}
              </Button>
            </form>

            <div className="mt-6 text-center">
              <p className="text-sm text-text-secondary/70">
                Already have an account?{' '}
                <Link to="/login" className="font-medium text-[#B79CFF] hover:text-white">
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function LoadingSpinnerInline({ size = 'sm' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizes = { sm: 'h-4 w-4', md: 'h-6 w-6', lg: 'h-8 w-8' }
  return (
    <div
      className={`animate-spin rounded-full border-2 border-current text-current ${sizes[size]}`}
      role="status"
      aria-label="Loading"
    >
      <span className="sr-only">Loading...</span>
    </div>
  )
}
