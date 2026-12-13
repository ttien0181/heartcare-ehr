import { useEffect, useState } from 'react';

// Heartcare EHR: from this window width, with the CDS Developer Panel closed, Patient View and Prescribe show the
// cards in a column at the right
export const TWO_COLUMN_MIN_WIDTH = 1200;

export const showsTwoColumns = (width, isContextVisible) => !isContextVisible && width >= TWO_COLUMN_MIN_WIDTH;

export const useWindowWidth = () => {
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return width;
};
