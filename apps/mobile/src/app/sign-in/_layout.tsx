import { Stack } from "expo-router";
import { useEffect, useRef } from "react";
import { finishSignIn } from "@/features/auth/session";
import { useTheme } from "@/ui/theme";

/** A modal flow: enter an email or phone, then the code, then a name. */
export default function SignInLayout() {
  const { colors } = useTheme();

  // However the modal closes (close button, swipe, finishing), resume what the
  // person wanted if they now have an account, or drop it.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // A development remount re-sets the flag before this runs.
      queueMicrotask(() => {
        if (!mounted.current) finishSignIn();
      });
    };
  }, []);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
