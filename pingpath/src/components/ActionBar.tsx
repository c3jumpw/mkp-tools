/**
 * Buttons that stay in reach at the bottom of a long screen: on phones they
 * sit just above the tab bar, on wider screens at the bottom of the window.
 */
export default function ActionBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky z-20 bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] md:bottom-0 -mx-4 md:-mx-8 px-4 md:px-8 py-3 mt-4 bg-bg/95 backdrop-blur border-t border-line">
      {children}
    </div>
  );
}
