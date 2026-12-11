import { createFileRoute } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { DemoNotice, PageHeading, PrimaryLink, SessionTable } from '@/components/vivamate/shared';
import { routeHead } from '@/lib/viva';
export const Route = createFileRoute('/sessions')({ head: () => routeHead('My sessions', 'Review sample viva sessions and discover your practice progress.'), component: Sessions });
function Sessions() { return <><PageHeading title="Every session counts." subtitle="Your practice journey, one conversation at a time." action={<PrimaryLink>Start new viva<ArrowRight size={16}/></PrimaryLink>}/><DemoNotice/><SessionTable all/></>; }
