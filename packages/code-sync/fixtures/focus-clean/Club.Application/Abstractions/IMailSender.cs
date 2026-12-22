// Copyright (c) 2026 Henrik Juhl. All rights reserved.
namespace Club.Application.Abstractions;

public interface IMailSender
{
    Task Send(string to);
}
