import React, { useEffect, useState } from 'react';
import { uz } from '../i18n';
import { ConfirmModal } from './ConfirmModal';

const FILE_NAME = 'temur-shatranji.png';

/** Shows the finished picture; how it can be sent depends on the device */
export const ShareModal: React.FC<{ picture: Blob; onClose: () => void }> = ({ picture, onClose }) => {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const created = URL.createObjectURL(picture);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [picture]);
  const files = [new File([picture], FILE_NAME, { type: 'image/png' })];
  const canShare = navigator.canShare?.({ files }) ?? false;

  return (
    <ConfirmModal title={uz.share.title} text={uz.share.text} onClose={onClose}>
      <img className="share-picture" src={url} alt={uz.share.alt} />
      {canShare && (
        <button
          type="button"
          className="btn btn-primary"
          // Closing the system's share sheet counts as an error there; nothing needs to be done
          onClick={() => void navigator.share({ files }).catch(() => {})}
        >
          {uz.share.send}
        </button>
      )}
      <a className={canShare ? 'btn btn-quiet' : 'btn btn-primary'} href={url} download={FILE_NAME}>
        {uz.share.save}
      </a>
      <button type="button" className="btn btn-quiet" onClick={onClose}>
        {uz.share.close}
      </button>
    </ConfirmModal>
  );
};
