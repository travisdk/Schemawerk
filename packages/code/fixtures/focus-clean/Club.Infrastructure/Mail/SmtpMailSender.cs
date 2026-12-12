// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Infrastructure.Mail;

public class SmtpMailSender : IMailSender
{
    public Task Send(string to) => Task.CompletedTask;
}
