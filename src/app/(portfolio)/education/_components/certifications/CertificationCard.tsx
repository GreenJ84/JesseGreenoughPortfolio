import Image from 'next/image';
import type { Certification } from '@/app/_lib/_types';
import css from './Certifications.module.css';

export default function CertificationCard({ certificate }: { certificate: Certification }) {
  return <li className={css.certCard}><article>
    <div className={css.certHead}>{certificate.image && <Image src={certificate.image} alt="" width={72} height={72} className={css.certImage} />}<div><p className={css.issuer}>{certificate.brief}</p><h4>{certificate.title}</h4></div></div>
    <p className={css.description}>{certificate.description}</p>
    {certificate.techs.length > 0 && <ul className={css.techs}>{certificate.techs.slice(0, 5).map(tech => <li key={tech}>{tech}</li>)}</ul>}
    {certificate.verificationUrl && <a className={css.certLink} href={certificate.verificationUrl} target="_blank" rel="noopener noreferrer">Verify credential ↗</a>}
    {certificate.document && <a className={css.certLink} href={`/api/documents/${certificate.document}`} target="_blank" rel="noopener noreferrer">View certificate PDF ↗</a>}
  </article></li>;
}
