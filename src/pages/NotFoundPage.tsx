import React from 'react';
import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('Page Not Found');
  return (
    <div className="container-editorial flex min-h-[70vh] flex-col items-center justify-center py-20 text-center">
      <p className="eyebrow mb-3">404</p>
      <h1 className="font-serif text-5xl font-light text-obsidian sm:text-6xl">
        This room is empty.
      </h1>
      <p className="mt-4 max-w-md text-sm text-stone">
        The page you requested has moved or no longer exists in the LYKHÉ archive.
      </p>
      <Link to="/" className="btn-primary mt-8">
        Return Home
      </Link>
    </div>
  );
}
