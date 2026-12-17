import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthForm, type View } from "@/components/auth-form";

const TITLES: Record<View, string> = { "sign-in": "Sign in", "sign-up": "Create account", "forgot-password": "Reset password" };
type Props = { params: Promise<{ path: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(TITLES).map((path) => ({ path }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: TITLES[(await params).path as View] };
}

export default async function AuthPage({ params }: Props) {
  const { path } = await params;
  if (!(path in TITLES)) notFound();
  return <AuthForm key={path} view={path as View} />;
}
