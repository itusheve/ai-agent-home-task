import { Link, useLocation } from 'react-router';
import { AuthForm } from './AuthForm.tsx';

const linkClass = 'font-medium text-gray-900 underline';

export function LoginPage() {
  const { search } = useLocation();
  return (
    <AuthForm
      mode="login"
      title="Log in"
      submitLabel="Log in"
      footer={
        <>
          New here?{' '}
          <Link to={`/join${search}`} className={linkClass}>
            Create an account
          </Link>
        </>
      }
    />
  );
}

export function JoinPage() {
  const { search } = useLocation();
  return (
    <AuthForm
      mode="join"
      title="Create your account"
      submitLabel="Join"
      footer={
        <>
          Already have an account?{' '}
          <Link to={`/login${search}`} className={linkClass}>
            Log in
          </Link>
        </>
      }
    />
  );
}
