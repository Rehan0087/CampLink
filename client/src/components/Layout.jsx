import { Outlet } from 'react-router-dom';

const Layout = () => {
    return (
        <main className="mx-auto w-full max-w-screen-2xl px-4 md:px-6 py-10 lg:py-12 relative">
            <div
                className="pointer-events-none absolute -top-24 right-0 h-64 w-64 rounded-full bg-primary/10 blur-[120px] animate-pulse-glow"
                aria-hidden="true"
            />
            <div
                className="pointer-events-none absolute top-1/3 -left-24 h-64 w-64 rounded-full bg-secondary/10 blur-[120px] animate-pulse-glow delay-200"
                aria-hidden="true"
            />
            <div className="relative z-10">
                <Outlet />
            </div>
        </main>
    );
};

export default Layout;
