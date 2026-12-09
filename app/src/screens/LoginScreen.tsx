import { AuthForm } from './SignUpScreen'; 

export default function LoginScreen({
  onSignUp,
  onForgotPassword,
}: {
  onSignUp: () => void;
  onForgotPassword: () => void;
}) {
  return (
    <AuthForm
      mode="login"
      onSwitch={onSignUp}
      onForgotPassword={onForgotPassword}
    />
  );
}