// SVG иконки для интерфейса
export const VideoIcon = ({ enabled = true }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    {enabled ? (
      <>
        <path d="M17 10.5V7C17 6.45 16.55 6 16 6H4C3.45 6 3 6.45 3 7V17C3 17.55 3.45 18 4 18H16C16.55 18 17 17.55 17 17V13.5L21 17.5V6.5L17 10.5Z" fill="currentColor"/>
      </>
    ) : (
      <>
        <path d="M17 10.5V7C17 6.45 16.55 6 16 6H4C3.45 6 3 6.45 3 7V17C3 17.55 3.45 18 4 18H16C16.55 18 17 17.55 17 17V13.5L21 17.5V6.5L17 10.5Z" fill="currentColor" opacity="0.5"/>
        <path d="M3 3L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
      </>
    )}
  </svg>
);

export const MicrophoneIcon = ({ enabled = true }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    {enabled ? (
      <>
        <path d="M12 14C13.1 14 14 13.1 14 12V6C14 4.9 13.1 4 12 4C10.9 4 10 4.9 10 6V12C10 13.1 10.9 14 12 14Z" fill="currentColor"/>
        <path d="M19 12V13C19 16.31 16.31 19 13 19H11C7.69 19 5 16.31 5 13V12H7V13C7 15.21 8.79 17 11 17H13C15.21 17 17 15.21 17 13V12H19Z" fill="currentColor"/>
        <path d="M12 20V22" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
      </>
    ) : (
      <>
        <path d="M12 14C13.1 14 14 13.1 14 12V6C14 4.9 13.1 4 12 4C10.9 4 10 4.9 10 6V12C10 13.1 10.9 14 12 14Z" fill="currentColor" opacity="0.5"/>
        <path d="M19 12V13C19 16.31 16.31 19 13 19H11C7.69 19 5 16.31 5 13V12H7V13C7 15.21 8.79 17 11 17H13C15.21 17 17 15.21 17 13V12H19Z" fill="currentColor" opacity="0.5"/>
        <path d="M3 3L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        <path d="M12 20V22" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
      </>
    )}
  </svg>
);

export const VideoIconTab = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M17 10.5V7C17 6.45 16.55 6 16 6H4C3.45 6 3 6.45 3 7V17C3 17.55 3.45 18 4 18H16C16.55 18 17 17.55 17 17V13.5L21 17.5V6.5L17 10.5Z" fill="currentColor"/>
  </svg>
);

export const ChatIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2Z" fill="currentColor"/>
  </svg>
);

export const VotingIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M19 3H5C3.9 3 3 3.9 3 5V19C3 20.1 3.9 21 5 21H19C20.1 21 21 20.1 21 19V5C21 3.9 20.1 3 19 3ZM19 19H5V5H19V19Z" fill="currentColor"/>
    <path d="M7 10H17V12H7V10ZM7 14H17V16H7V14Z" fill="currentColor"/>
  </svg>
);

export const FileShareIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M18 16.08C17.24 16.08 16.56 16.38 16.04 16.85L8.91 12.35C8.96 12.24 9 12.12 9 12C9 11.88 8.96 11.76 8.91 11.65L15.96 7.19C16.5 7.69 17.21 8 18 8C19.66 8 21 6.66 21 5C21 3.34 19.66 2 18 2C16.34 2 15 3.34 15 5C15 5.12 15.04 5.24 15.09 5.35L8.04 9.81C7.5 9.31 6.79 9 6 9C4.34 9 3 10.34 3 12C3 13.66 4.34 15 6 15C6.79 15 7.5 14.69 8.04 14.19L15.16 18.69C15.11 18.8 15.08 18.92 15.08 19.05C15.08 20.61 16.39 21.92 17.95 21.92C19.51 21.92 20.82 20.61 20.82 19.05C20.82 17.49 19.51 16.18 17.95 16.18L18 16.08Z" fill="currentColor"/>
  </svg>
);

