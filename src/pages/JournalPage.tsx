import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Reveal } from '../components/ui/Reveal';
import { JOURNAL_STORIES } from '../data/catalog';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function JournalPage() {
  useDocumentTitle('Journal & Campaigns');

  return (
    <div className="min-h-screen bg-ivory">
      <section className="border-b border-sand bg-sand-pale/60 py-16 lg:py-24">
        <div className="container-editorial">
          <p className="eyebrow mb-3">Editorial Monograph</p>
          <h1 className="font-serif text-5xl font-light text-obsidian sm:text-6xl">The Journal</h1>
          <p className="mt-4 max-w-xl text-sm text-graphite">
            Essays on architecture, natural textiles, Italian mill heritage, and the quiet discipline behind each LYKHÉ collection.
          </p>
        </div>
      </section>

      <section className="container-editorial py-16 lg:py-24 space-y-20">
        {JOURNAL_STORIES.map((story, idx) => (
          <Reveal key={story.id}>
            <article className="grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className={`aspect-[16/10] overflow-hidden bg-sand-pale lg:col-span-7 ${idx % 2 === 1 ? 'lg:order-2' : ''}`}>
                <img src={story.image} alt={story.title} className="h-full w-full object-cover" />
              </div>
              <div className={`space-y-4 lg:col-span-5 ${idx % 2 === 1 ? 'lg:order-1 lg:pr-8' : 'lg:pl-8'}`}>
                <p className="eyebrow">{story.category} Â· {story.readTime}</p>
                <h2 className="font-serif text-4xl font-light text-obsidian">{story.title}</h2>
                <p className="text-sm leading-relaxed text-graphite">{story.excerpt}</p>
                <Link to="/shop" className="nav-link inline-flex items-center gap-1.5 pt-2">
                  Explore Referenced Pieces <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          </Reveal>
        ))}
      </section>
    </div>
  );
}
