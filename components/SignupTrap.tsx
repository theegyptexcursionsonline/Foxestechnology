import { SIGNUP_TRAP_FIELD } from '@/lib/priority-list';

/**
 * A field no person sees, reaches by keyboard or hears from a screen reader. Scripts that fill in
 * every field of a form fill this one too, and the sign-up endpoint refuses what arrives with it
 * filled. Place it inside the form; the submit handler reads it with `readSignupTrap`.
 */
export default function SignupTrap() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute h-0 w-0 overflow-hidden opacity-0">
      <label>
        Website
        <input type="text" name={SIGNUP_TRAP_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}
